import { githubClient } from "./github.ts";
export function publicHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !url.hostname.includes(".") ||
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
        url.hostname,
      ) ||
      /\.(local|internal|localhost)$/.test(url.hostname) ||
      url.hostname.includes(":")
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
export const isProduction = (deployment: any) =>
  deployment.production_environment === true || /^production$/i.test(deployment.environment ?? "");
export function deploymentRecord(project: string, deployment: any, status: any) {
  return {
    project_id: project,
    id: String(deployment.id),
    state: String(status.state ?? "pending"),
    url: publicHttpsUrl(String(status.environment_url || deployment.environment_url || "")),
    sha: String(deployment.sha ?? ""),
    author: String(status.creator?.login ?? deployment.creator?.login ?? ""),
    created_at: Number.isFinite(Date.parse(status.created_at))
      ? new Date(status.created_at).toISOString()
      : new Date().toISOString(),
    description: String(status.description ?? "").slice(0, 300),
  };
}
export async function deploymentHistory(repo: string, token: string | null, project: string) {
  const github = githubClient(repo, token),
    list = await github("/deployments?per_page=30"),
    production = (Array.isArray(list) ? list : []).filter(isProduction).slice(0, 10),
    records: any[] = [];
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(3, production.length) }, async () => {
      while (cursor < production.length) {
        const deployment = production[cursor++],
          statuses = await github(`/deployments/${deployment.id}/statuses?per_page=1`);
        if (statuses[0]) records.push(deploymentRecord(project, deployment, statuses[0]));
      }
    }),
  );
  return records;
}
export async function capturePreview(admin: any, record: any, manualUrl?: string | null) {
  if (record.state !== "success") return;
  const site = publicHttpsUrl(manualUrl || record.url || "");
  if (!site) return;
  const target = new URL(site);
  target.searchParams.set("devug_preview", record.sha.slice(0, 12) || record.id);
  // mShots returns a default placeholder while a new screenshot is being rendered.
  // Retry rather than saving that placeholder as a successful site preview.
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, attempt * 4000));
    try {
      const response = await fetch(
        `https://s.wordpress.com/mshots/v1/${encodeURIComponent(target.href)}?w=960&h=600`,
        { signal: AbortSignal.timeout(12000) },
      );
      if (!response.ok || /\/default(?:\?|$)/.test(response.url)) continue;
      const mime = response.headers.get("content-type")?.split(";")[0],
        extension =
          mime === "image/png"
            ? "png"
            : mime === "image/jpeg"
              ? "jpg"
              : mime === "image/webp"
                ? "webp"
                : null;
      if (!extension) continue;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > 5242880 || bytes.length < 1000) continue;
      const path = `${record.project_id}/${record.id}.${extension}`;
      const { error } = await admin.storage
        .from("project-flow-previews")
        .upload(path, bytes, { contentType: mime, upsert: true });
      if (error) continue;
      await admin
        .from("project_flow_deployments")
        .update({ screenshot_path: path })
        .eq("project_id", record.project_id)
        .eq("id", record.id);
      return;
    } catch {
      /* A failed external capture never changes deployment status. */
    }
  }
}
