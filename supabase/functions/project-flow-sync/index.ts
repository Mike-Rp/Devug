import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { GitHubError, githubClient, readRepository, verifyGitHubSignature } from "./github.ts";
import {
  capturePreview,
  deploymentHistory,
  deploymentRecord,
  isProduction,
} from "./deployments.ts";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const background = (job: Promise<unknown>) => EdgeRuntime.waitUntil(job.catch(() => {}));
async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      throw new Error("Request is too large.");
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}
async function rpc(admin: any, name: string, args: Record<string, unknown>) {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw error;
  return data;
}
async function sync(admin: any, project: string, connection: any, run: string) {
  try {
    const { data: previous } = await admin
      .from("project_flows")
      .select("*")
      .eq("project_id", project)
      .maybeSingle();
    const result = await readRepository(connection.project.repo, connection.token, previous);
    const applied = await rpc(admin, "finish_devug_flow_sync", {
      p_project: project,
      p_generation: run,
      p_result: {
        repo: connection.project.repo,
        branch: result.branch,
        sha: result.sha,
        commit_message: result.message,
        ...(!result.unchanged ? { graphs: result.graphs, mermaid: result.mermaid } : {}),
      },
    });
    if (!applied) return;
    try {
      const history = await deploymentHistory(connection.project.repo, connection.token, project);
      if (history.length) {
        await admin
          .from("project_flow_deployments")
          .upsert(history, { onConflict: "project_id,id" });
        const latest = history
          .filter((record) => record.state === "success")
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
        if (latest) await capturePreview(admin, latest, connection.project.live_url);
      }
    } catch {
      /* Deployment permissions can differ from repository read permissions. */
    }
  } catch (cause) {
    const message =
      cause && typeof cause === "object" && "message" in cause
        ? String(cause.message)
        : "Could not sync this repository.";
    await rpc(admin, "finish_devug_flow_sync", {
      p_project: project,
      p_generation: run,
      p_result: {},
      p_error: message,
    });
  }
}
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return reply(405, { message: "Method not allowed." });
  const url = Deno.env.get("SUPABASE_URL")!,
    admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    params = new URL(request.url).searchParams;
  try {
    if (params.get("mode") === "webhook") {
      const project = params.get("project");
      if (!project) return reply(400, { message: "Missing project." });
      const connection = await rpc(admin, "get_devug_flow_connection", { p_project: project }),
        buffer = await readBody(request, 5242880);
      if (
        buffer.length > 5242880 ||
        !connection.secret ||
        !(await verifyGitHubSignature(
          connection.secret,
          buffer,
          request.headers.get("X-Hub-Signature-256"),
        ))
      )
        return reply(401, { message: "Invalid webhook signature." });
      const payload = JSON.parse(new TextDecoder().decode(buffer)),
        event = request.headers.get("X-GitHub-Event");
      if (
        payload.repository?.full_name?.toLowerCase() !== connection.project.repo.toLowerCase() ||
        connection.repo?.toLowerCase() !== connection.project.repo.toLowerCase()
      )
        return reply(403, { message: "Repository does not match this project." });
      if (event === "ping") return reply(200, { received: true });
      const delivery = request.headers.get("X-GitHub-Delivery");
      if (!delivery || delivery.length > 100) return reply(400, { message: "Missing delivery ID." });
      if (event === "push") {
        if (payload.deleted || payload.ref !== `refs/heads/${payload.repository.default_branch}`)
          return reply(202, { ignored: true });
        // Commit SHA deduplication makes redelivery safe even if Flow sync failed.
        await rpc(admin, "record_devug_push", {
          p_project: project,
          p_repo: payload.repository.full_name,
          p_commits: payload.commits ?? [],
        });
      }
      if (
        !(await rpc(admin, "accept_devug_flow_delivery", {
          p_project: project,
          p_delivery: delivery,
        }))
      )
        return reply(202, { duplicate: true });
      if (event === "push") {
        const run = await rpc(admin, "claim_devug_flow_sync", { p_project: project });
        background(sync(admin, project, connection, run));
        return reply(202, { syncing: true });
      }
      if (
        event === "deployment_status" &&
        payload.deployment &&
        payload.deployment_status &&
        isProduction(payload.deployment)
      ) {
        const record = deploymentRecord(project, payload.deployment, payload.deployment_status),
          { error } = await admin
            .from("project_flow_deployments")
            .upsert(record, { onConflict: "project_id,id" });
        if (error) throw error;
        background(capturePreview(admin, record, connection.project.live_url));
        return reply(202, { received: true });
      }
      return reply(202, { ignored: true });
    }
    const jwt = request.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return reply(401, { message: "Sign in to open Flow." });
    const {
      data: { user },
      error,
    } = await admin.auth.getUser(jwt);
    if (error || !user) return reply(401, { message: "Sign in to open Flow." });
    const text = new TextDecoder().decode(await readBody(request, 20000));
    const body = JSON.parse(text),
      project = body.project;
    if (typeof project !== "string") return reply(400, { message: "Choose a project." });
    let connection = await rpc(admin, "get_devug_flow_connection", {
      p_project: project,
      p_actor: user.id,
    });
    if (!connection.project.repo)
      return reply(400, { message: "Connect a GitHub repository in General settings first." });
    if (body.action === "configure") {
      if (!connection.owner)
        return reply(403, { message: "Only the owner can configure GitHub sync." });
      const token = typeof body.token === "string" && body.token ? body.token : connection.token,
        secret =
          connection.secret ||
          Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
      const github = githubClient(connection.project.repo, token);
      await github("");
      let hookId =
          connection.repo?.toLowerCase() === connection.project.repo.toLowerCase()
            ? connection.hook_id
            : null,
        hookError: string | null = null;
      if (
        connection.hook_id &&
        connection.repo &&
        connection.repo.toLowerCase() !== connection.project.repo.toLowerCase()
      )
        try {
          await githubClient(connection.repo, connection.token)(`/hooks/${connection.hook_id}`, {
            method: "DELETE",
          });
        } catch {
          hookError =
            "The old repository webhook could not be removed. Remove its Devug hook from GitHub when convenient.";
        }
      await rpc(admin, "set_devug_flow_connection", {
        p_actor: user.id,
        p_project: project,
        p_repo: connection.project.repo,
        p_token: token,
        p_secret: secret,
        p_hook_id: hookId,
      });
      if (token) {
        try {
          const endpoint = `${url}/functions/v1/project-flow-sync?mode=webhook&project=${encodeURIComponent(project)}`;
          const hook = await github(hookId ? `/hooks/${hookId}` : "/hooks", {
            method: hookId ? "PATCH" : "POST",
            body: JSON.stringify({
              name: "web",
              active: true,
              events: ["push", "deployment_status"],
              config: { url: endpoint, content_type: "json", secret, insecure_ssl: "0" },
            }),
          });
          hookId = hook.id;
        } catch (cause) {
          if (
            cause instanceof GitHubError &&
            (cause.status === 403 || cause.status === 404 || cause.status === 422)
          ) {
            hookId = null;
            hookError = "Authorize GitHub repository hooks to enable automatic push sync.";
          } else throw cause;
        }
      } else
        hookError = "Connect GitHub with repository hook access to enable automatic push sync.";
      await rpc(admin, "set_devug_flow_connection", {
        p_actor: user.id,
        p_project: project,
        p_repo: connection.project.repo,
        p_token: token,
        p_secret: secret,
        p_hook_id: hookId,
      });
      connection = await rpc(admin, "get_devug_flow_connection", {
        p_project: project,
        p_actor: user.id,
      });
      const run = await rpc(admin, "claim_devug_flow_sync", { p_project: project });
      background(sync(admin, project, connection, run));
      return reply(202, { syncing: true, webhook_ready: !!hookId, message: hookError });
    }
    if (body.action !== "sync") return reply(400, { message: "Unknown Flow action." });
    if (connection.repo !== connection.project.repo)
      return reply(400, { message: "The owner needs to connect this repository before syncing." });
    const run = await rpc(admin, "claim_devug_flow_sync", { p_project: project });
    background(sync(admin, project, connection, run));
    return reply(202, { syncing: true });
  } catch (cause) {
    const code = cause && typeof cause === "object" && "code" in cause ? cause.code : "",
      message =
        cause && typeof cause === "object" && "message" in cause
          ? String(cause.message)
          : "Could not complete Flow sync.";
    return reply(code === "42501" ? 403 : 400, { message });
  }
});
