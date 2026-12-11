import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const moduleUrl = async (path, replacements = {}) => {
  let source = await readFile(new URL(path, import.meta.url), "utf8");
  for (const [from, to] of Object.entries(replacements)) source = source.replaceAll(from, to);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
};
const analyzeUrl = await moduleUrl("../supabase/functions/project-flow-sync/analyze.ts", {
  "npm:typescript@5.7.3": import.meta.resolve("typescript"),
});
const { pagesGraph, databaseGraph, architectureGraph } = await import(analyzeUrl);
const githubUrl = await moduleUrl("../supabase/functions/project-flow-sync/github.ts", {
  "./analyze.ts": analyzeUrl,
});
const { readRepository, markUpdated, verifyGitHubSignature } = await import(githubUrl);
const { starterTasks, flowTabs } = await import(await moduleUrl("../src/lib/project-types.ts"));
const { safeLiveUrl, linkedFlowTasks, layoutGraph } = await import(
  await moduleUrl("../src/lib/flow-utils.ts")
);

test("project types expose the requested views and generate distinct unassigned starter tasks", () => {
  assert.deepEqual(flowTabs("game"), ["Game flow", "Scenes"]);
  assert.deepEqual(flowTabs("website"), ["Pages", "Live site"]);
  for (const type of ["website", "web-system", "app", "game"]) {
    const tasks = starterTasks(type, "p", "TST", "actor");
    assert.equal(tasks.length, 5);
    assert.equal(new Set(tasks.map((t) => t.id)).size, 5);
    assert.ok(
      tasks.every(
        (task) =>
          task.project === "p" &&
          task.reporter === "actor" &&
          !task.assignee &&
          task.status === "To Do",
      ),
    );
  }
});
test("Next.js route groups and React Router nested routes create page nodes and navigation edges", () => {
  const next = pagesGraph({
    "app/(site)/page.tsx": 'export default () => <a href="/about">About</a>',
    "app/(site)/about/page.tsx": "export default () => <p>About</p>",
    "pages/api/secret.ts": "export default ()=>null",
    "pages/blog/[slug].tsx": "export default ()=>null",
  });
  assert.deepEqual(next.nodes.map((n) => n.label).sort(), ["/", "/about", "/blog/[slug]"]);
  assert.equal(next.edges[0].source, "page:/");
  assert.equal(next.edges[0].target, "page:/about");
  const router = pagesGraph({
    "src/router.tsx": `import Home from './Home'; import Settings from './Settings'; const routes=[{path:'/app',element:<Home/>,children:[{path:'settings',element:<Settings/>}]}]`,
    "src/Home.tsx": 'export default ()=> <Link to="/app/settings">Settings</Link>',
    "src/Settings.tsx": "export default ()=>null",
  });
  assert.deepEqual(
    router.nodes.map((n) => n.label),
    ["/app", "/app/settings"],
  );
  assert.equal(router.nodes[0].file, "src/Home.tsx");
  assert.equal(router.edges[0].target, "page:/app/settings");
});
test("SQL schema extraction handles constraints, ALTER columns, comments and quoted function bodies", () => {
  const graph = databaseGraph({
    "supabase/migrations/001.sql": `-- create table fake(id int);\ncreate table public.projects(id uuid primary key, name varchar(120) not null);create table tasks(id uuid primary key,project_id uuid references public.projects(id),details text default 'a,b',constraint owner_fk foreign key(id) references auth.users(id));create function f() returns void as $$begin create table secret(nope text);end$$ language plpgsql;alter table tasks add column done boolean default false, add column priority text;alter table tasks drop column priority;`,
  });
  assert.equal(graph.nodes.length, 3);
  assert.ok(graph.nodes.some((n) => n.id === "table:auth.users"));
  const task = graph.nodes.find((n) => n.id === "table:public.tasks");
  assert.ok(task.columns.includes("done boolean"));
  assert.ok(!task.columns.some((c) => c.startsWith("priority")));
  assert.equal(graph.edges.length, 2);
});
test("architecture detects the actual stack and source-file changes mark nodes for 24h without moving old timestamps", () => {
  const graph = architectureGraph({
    "package.json": '{"dependencies":{"react":"19","@supabase/supabase-js":"2"}}',
    "supabase/functions/sync/index.ts": 'fetch("https://api.example.com/data")',
    "src/files.ts": 'client.storage.from("files")',
  });
  assert.ok(graph.nodes.some((n) => n.label === "React"));
  assert.ok(graph.nodes.some((n) => n.label === "Storage"));
  assert.ok(graph.nodes.some((n) => n.label === "Edge Functions"));
  assert.ok(graph.nodes.some((n) => n.label === "api.example.com"));
  const first = markUpdated({ architecture: graph }, {}, "First", "2026-12-11T00:00:00Z"),
    same = markUpdated({ architecture: graph }, first, "Second", "2026-12-12T00:00:00Z");
  assert.equal(same.architecture.nodes[0].updated_at, "2026-12-11T00:00:00Z");
  const changed = {
      ...graph,
      nodes: graph.nodes.map((n, i) => (i === 0 ? { ...n, source_hash: "changed" } : n)),
    },
    next = markUpdated({ architecture: changed }, first, "Update UI", "2026-12-12T00:00:00Z");
  assert.equal(next.architecture.nodes[0].commit_message, "Update UI");
});
test("webhooks require an exact valid SHA-256 HMAC and reject tampered payloads", async () => {
  const secret = "test-secret",
    body = new TextEncoder().encode('{"ref":"refs/heads/main"}'),
    key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    ),
    signed = new Uint8Array(await crypto.subtle.sign("HMAC", key, body)),
    signature = "sha256=" + Array.from(signed, (b) => b.toString(16).padStart(2, "0")).join("");
  assert.equal(await verifyGitHubSignature(secret, body, signature), true);
  assert.equal(
    await verifyGitHubSignature(secret, new TextEncoder().encode("{}"), signature),
    false,
  );
  assert.equal(await verifyGitHubSignature(secret, body, null), false);
});
test("cached commit sync does not fetch file contents and unsafe production URLs are rejected", async () => {
  let requests = 0;
  const result = await readRepository(
    "owner/repo",
    null,
    { sha: "same", repo: "owner/repo" },
    async (url) => {
      requests++;
      return new Response(
        JSON.stringify(
          url.includes("/commits/")
            ? { sha: "same", commit: { message: "Existing" } }
            : { default_branch: "main" },
        ),
        { status: 200 },
      );
    },
  );
  assert.equal(result.unchanged, true);
  assert.equal(requests, 2);
  for (const value of [
    "http://example.com",
    "https://localhost",
    "https://127.0.0.1",
    "https://10.0.0.1",
    "https://user:pass@example.com",
    "javascript:alert(1)",
  ])
    assert.equal(safeLiveUrl(value), null);
  assert.equal(safeLiveUrl("https://example.com"), "https://example.com/");
  const graph = { nodes: [{ id: "page:/home", label: "Home", kind: "page" }], edges: [] };
  assert.equal(layoutGraph(graph)[0].position.x, 0);
  assert.equal(
    linkedFlowTasks(graph.nodes[0], [
      { title: "Polish homepage", description: "" },
      { title: "Other", description: "Fix home navigation" },
    ]).length,
    2,
  );
});

test("the Flow handler authenticates members, verifies webhook signatures and ignores non-default pushes", async () => {
  let handler,
    claimed = 0,
    reads = 0;
  const jobs = [],
    calls = [];
  const connection = {
    project: { repo: "owner/repo" },
    repo: "owner/repo",
    secret: "test-secret",
    token: null,
    owner: false,
  };
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null }) };
  globalThis.Deno = {
    env: { get: () => "https://unit.test" },
    serve: (fn) => {
      handler = fn;
    },
  };
  globalThis.EdgeRuntime = { waitUntil: (job) => jobs.push(job) };
  globalThis.flowHandlerMocks = {
    createClient: () => ({
      auth: {
        getUser: async (token) => ({
          data: { user: token === "valid" ? { id: "member" } : null },
          error: null,
        }),
      },
      from: () => query,
      rpc: async (name, args) => {
        calls.push({ name, args });
        return {
          data:
            name === "get_devug_flow_connection"
              ? connection
              : name === "claim_devug_flow_sync"
                ? (claimed++, "generation")
                : true,
          error: null,
        };
      },
    }),
    readRepository: async () => {
      reads++;
      return { sha: "new", branch: "main", message: "Change", graphs: {}, mermaid: {} };
    },
    deploymentHistory: async () => [],
    capturePreview: async () => {},
    deploymentRecord: () => ({}),
    isProduction: () => false,
    verifyGitHubSignature,
    GitHubError: class extends Error {},
    githubClient: () => async () => ({}),
  };
  let source = await readFile(
    new URL("../supabase/functions/project-flow-sync/index.ts", import.meta.url),
    "utf8",
  );
  source = source
    .replace(
      /import[\s\S]*?from ["']npm:@supabase[^"']+["'];?/,
      "const {createClient}=globalThis.flowHandlerMocks;",
    )
    .replace(
      /import[\s\S]*?from ["']\.\/github\.ts["'];?/,
      "const {GitHubError,githubClient,readRepository,verifyGitHubSignature}=globalThis.flowHandlerMocks;",
    )
    .replace(
      /import[\s\S]*?from ["']\.\/deployments\.ts["'];?/,
      "const {capturePreview,deploymentHistory,deploymentRecord,isProduction}=globalThis.flowHandlerMocks;",
    );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const send = (body, token) =>
    handler(
      new Request("https://unit.test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
  try {
    await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
    assert.equal((await send({ action: "sync", project: "p" })).status, 401);
    assert.equal((await send({ action: "sync", project: "p" }, "wrong")).status, 401);
    assert.equal(calls.length, 0);
    assert.equal(
      (await send({ action: "configure", project: "p", token: "pretend-owner" }, "valid")).status,
      403,
    );
    assert.equal(claimed, 0);
    const webhook = async (ref, signed = true) => {
      const body = JSON.stringify({
          repository: { full_name: "owner/repo", default_branch: "main" },
          ref,
        }),
        key = await crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(connection.secret),
          { name: "HMAC", hash: "SHA-256" },
          false,
          ["sign"],
        ),
        signature =
          "sha256" +
          (signed ? "=" : "!") +
          Buffer.from(
            await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
          ).toString("hex");
      return handler(
        new Request("https://unit.test?mode=webhook&project=p", {
          method: "POST",
          headers: {
            "X-Hub-Signature-256": signature,
            "X-GitHub-Event": "push",
            "X-GitHub-Delivery": crypto.randomUUID(),
          },
          body,
        }),
      );
    };
    assert.equal((await webhook("refs/heads/main", false)).status, 401);
    assert.equal((await (await webhook("refs/heads/feature")).json()).ignored, true);
    assert.equal(claimed, 0);
    assert.equal((await webhook("refs/heads/main")).status, 202);
    await Promise.all(jobs);
    assert.equal(claimed, 1);
    assert.equal(reads, 1);
    assert.ok(calls.some((call) => call.name === "finish_devug_flow_sync"));
  } finally {
    delete globalThis.Deno;
    delete globalThis.EdgeRuntime;
    delete globalThis.flowHandlerMocks;
  }
});
