import { analyzeRepository, type SourceFiles } from "./analyze.ts";

export class GitHubError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
const repoName = (repo: string) => {
  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) throw new Error("Invalid GitHub repository.");
  return repo.split("/").map(encodeURIComponent).join("/");
};
export function githubClient(repo: string, token?: string | null, fetcher: typeof fetch = fetch) {
  const base = `https://api.github.com/repos/${repoName(repo)}`;
  return async (path: string, options: RequestInit = {}) => {
    const response = await fetcher(base + path, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    if (!response.ok)
      throw new GitHubError(
        response.status === 404
          ? "Repository or branch was not found, or GitHub access is missing."
          : response.status === 401
            ? "GitHub access expired. Reconnect GitHub."
            : response.status === 403 || response.status === 429
              ? "GitHub permissions or request limit prevented this operation."
              : "GitHub could not complete the request.",
        response.status,
      );
    return response.status === 204 ? null : response.json();
  };
}
export function markUpdated(
  graphs: Record<string, ReturnType<typeof analyzeRepository>["pages"]>,
  previous: Record<string, any>,
  message: string,
  now = new Date().toISOString(),
) {
  return Object.fromEntries(
    Object.entries(graphs).map(([kind, graph]) => [
      kind,
      {
        ...graph,
        nodes: graph.nodes.map((node) => {
          const old = previous?.[kind]?.nodes?.find((item: any) => item.id === node.id);
          const clean = (item: any) =>
            item
              ? {
                  id: item.id,
                  label: item.label,
                  kind: item.kind,
                  file: item.file,
                  columns: item.columns,
                  source_hash: item.source_hash,
                }
              : null;
          const changed = JSON.stringify(clean(old)) !== JSON.stringify(clean(node));
          return {
            ...node,
            updated_at: changed ? now : old?.updated_at,
            commit_message: changed ? message : old?.commit_message,
          };
        }),
      },
    ]),
  );
}
export async function readRepository(
  repo: string,
  token: string | null,
  previous: any,
  fetcher: typeof fetch = fetch,
) {
  const github = githubClient(repo, token, fetcher),
    info = await github(""),
    branch = info.default_branch;
  if (typeof branch !== "string") throw new Error("GitHub did not return a default branch.");
  const commit = await github(`/commits/${encodeURIComponent(branch)}`),
    sha = commit.sha,
    message = String(commit.commit?.message ?? "").slice(0, 500);
  if (previous?.sha === sha && previous.repo === repo)
    return { unchanged: true, branch, sha, message };
  const tree = await github(`/git/trees/${encodeURIComponent(sha)}?recursive=1`);
  if (tree.truncated)
    throw new Error(
      "GitHub truncated this repository tree. Split the project or provide a smaller connected repository.",
    );
  const candidates = (tree.tree as { path: string; type: string; size?: number; sha: string }[])
    .filter(
      (item) =>
        item.type === "blob" &&
        !/(?:^|\/)(?:node_modules|vendor|dist|build|coverage|\.git|\.next)\//.test(item.path) &&
        !/(?:^|\/)\.env/.test(item.path) &&
        (/(?:^|\/)package\.json$/.test(item.path) ||
          /^docs\/(?:flow|scenes)\.mmd$/.test(item.path) ||
          /(?:^|\/)supabase\/migrations\/.*\.sql$/.test(item.path) ||
          (/\.[cm]?[jt]sx?$/.test(item.path) &&
            (/^(?:src|app|pages|routes|supabase\/functions)\//.test(item.path) ||
              /^(?:next|vite|astro|svelte)\.config\./.test(item.path)))),
    )
    .sort((a, b) => {
      const score = (path: string) =>
        /^docs\//.test(path)
          ? 0
          : /package\.json$/.test(path)
            ? 1
            : /migrations\//.test(path)
              ? 2
              : /route|router|App\.|\/page\.|pages\//i.test(path)
                ? 3
                : 4;
      return score(a.path) - score(b.path) || a.path.localeCompare(b.path);
    });
  const maximum = token ? 140 : 35,
    files: SourceFiles = {},
    warnings: string[] = [];
  if (candidates.length > maximum)
    warnings.push(
      `Analyzed ${maximum} of ${candidates.length} relevant files. Dynamic or unscanned routes may be missing.`,
    );
  const selected = candidates.slice(0, maximum).filter((item) => {
    if ((item.size ?? 0) > 250000) {
      warnings.push(`Skipped large file ${item.path}`);
      return false;
    }
    return true;
  });
  let cursor = 0,
    budget = 0;
  await Promise.all(
    Array.from({ length: Math.min(5, selected.length) }, async () => {
      while (cursor < selected.length) {
        const item = selected[cursor++],
          blob = await github(`/git/blobs/${encodeURIComponent(item.sha)}`);
        if (blob.encoding !== "base64") continue;
        const data = Uint8Array.from(atob(blob.content.replace(/\s/g, "")), (c) => c.charCodeAt(0));
        budget += data.length;
        if (budget > 8000000)
          throw new Error("Repository analysis exceeded the source-size limit.");
        try {
          files[item.path] = new TextDecoder("utf-8", { fatal: true }).decode(data);
        } catch {
          warnings.push(`Skipped non-UTF-8 file ${item.path}`);
        }
      }
    }),
  );
  const graphs = analyzeRepository(files);
  for (const graph of Object.values(graphs)) {
    graph.warnings = [...(graph.warnings ?? []), ...warnings];
    for (const node of graph.nodes)
      if (node.file && files[node.file])
        node.source_hash = Array.from(
          new Uint8Array(
            await crypto.subtle.digest("SHA-256", new TextEncoder().encode(files[node.file])),
          ),
          (byte) => byte.toString(16).padStart(2, "0"),
        ).join("");
  }
  return {
    unchanged: false,
    branch,
    sha,
    message,
    graphs: markUpdated(graphs, previous?.repo === repo ? (previous.graphs ?? {}) : {}, message),
    mermaid: {
      ...(files["docs/flow.mmd"] ? { flow: files["docs/flow.mmd"].slice(0, 50000) } : {}),
      ...(files["docs/scenes.mmd"] ? { scenes: files["docs/scenes.mmd"].slice(0, 50000) } : {}),
    },
  };
}
export async function verifyGitHubSignature(
  secret: string,
  body: Uint8Array,
  signature: string | null,
) {
  if (!/^sha256=[a-f0-9]{64}$/.test(signature ?? "")) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(signature!.slice(7).match(/../g)!, (hex) => parseInt(hex, 16));
  return crypto.subtle.verify("HMAC", key, bytes, body);
}
