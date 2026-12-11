import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  Image,
  RefreshCw,
  Workflow,
  X,
} from "lucide-react";
import { useDatabase } from "../database";
import { useStore } from "../store";
import { supabase } from "../lib/supabase";
import { teamRpc } from "../lib/team";
import { effectiveProjectType, flowTabs, hasProjectFlow, starterMermaid } from "../lib/project-types";
import { invokeFlow } from "../lib/flow-api";
import { copyToClipboard } from "../lib/clipboard";
import { authRedirectUrl, captureAuthDestination } from "../lib/auth-return";
import { linkedFlowTasks, safeLiveUrl } from "../lib/flow-utils";
import type { FlowDeployment, FlowNode, FlowSnapshot } from "../lib/flow-types";
import type { Project } from "../data";
import { Button, Input, Modal, Shortcut, Textarea } from "../ui";
import { PageHeader } from "../shell";
import FlowCanvas from "../components/FlowCanvas";
const MermaidCanvas = lazy(() => import("../components/MermaidCanvas"));
const EMPTY: import("../lib/flow-types").FlowGraph = { nodes: [], edges: [] };
const relative = (value: string | null) => {
  if (!value) return "Not synced yet";
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000));
  return minutes < 1
    ? "just now"
    : minutes < 60
      ? `${minutes}m ago`
      : minutes < 1440
        ? `${Math.floor(minutes / 60)}h ago`
        : new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

function useProjectFlow(project: string, live: boolean) {
  const [snapshot, setSnapshot] = useState<FlowSnapshot | null>(null),
    [deployments, setDeployments] = useState<FlowDeployment[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(live);
  const refresh = useCallback(
    async (signal?: { active: boolean }) => {
      if (!live || !supabase) return;
      const [flow, history] = await Promise.all([
        supabase.from("project_flows").select("*").eq("project_id", project).maybeSingle(),
        supabase
          .from("project_flow_deployments")
          .select("*")
          .eq("project_id", project)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      if (signal && !signal.active) return;
      if (flow.error || history.error) {
        setError("Could not load Flow. Check the connection and try again.");
        setLoading(false);
        return;
      }
      setSnapshot((previous) =>
        JSON.stringify(previous) === JSON.stringify(flow.data)
          ? previous
          : (flow.data as FlowSnapshot | null),
      );
      setDeployments((previous) =>
        JSON.stringify(previous) === JSON.stringify(history.data ?? [])
          ? previous
          : ((history.data ?? []) as FlowDeployment[]),
      );
      setError("");
      setLoading(false);
    },
    [project, live],
  );
  useEffect(() => {
    if (!live || !supabase) return;
    const state = { active: true };
    void refresh(state);
    const channel = supabase
      .channel(`devug:flow:${project}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "project_flows",
          filter: `project_id=eq.${project}`,
        },
        () => void refresh(state),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "project_flow_deployments",
          filter: `project_id=eq.${project}`,
        },
        () => void refresh(state),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh(state);
      });
    const focus = () => {
        if (!document.hidden) void refresh(state);
      },
      timer = window.setInterval(focus, 15000);
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    document.addEventListener("visibilitychange", focus);
    return () => {
      state.active = false;
      void supabase!.removeChannel(channel);
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [project, live, refresh]);
  return { snapshot, setSnapshot, deployments, error, loading, refresh };
}

function LiveSite({ project, deployments }: { project: Project; deployments: FlowDeployment[] }) {
  const s = useStore(),
    latest = deployments.find((item) => item.state !== "inactive"),
    success = deployments.find((item) => item.state === "success"),
    url = safeLiveUrl(project.live_url || success?.url || latest?.url || ""),
    [image, setImage] = useState("");
  useEffect(() => {
    if (!success?.screenshot_path || !supabase) {
      setImage("");
      return;
    }
    let active = true;
    const load = () => {
      void supabase!.storage
        .from("project-flow-previews")
        .createSignedUrl(success.screenshot_path!, 300)
        .then(({ data }) => {
          if (active) setImage(data?.signedUrl ?? "");
        });
    };
    load();
    const timer = setInterval(load, 240000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [success?.screenshot_path]);
  const state = latest?.state ?? (url ? "success" : "pending"),
    label =
      state === "success"
        ? "Live"
        : state === "failure" || state === "error"
          ? "Failed"
          : "Deploying";
  return (
    <div className="space-y-5">
      <section className="rounded-[18px] border border-white/10 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-xs ${label === "Live" ? "bg-done/10 text-done" : label === "Failed" ? "bg-danger/10 text-danger" : "bg-accent/10 text-accent"}`}
            >
              {!latest && !url ? "No deployment yet" : label}
            </span>
            <h2 className="mt-3 break-all text-lg font-semibold">
              {url || "Waiting for a production URL"}
            </h2>
            <p className="mt-1 text-xs text-label2">
              {project.live_url
                ? "Manual production URL"
                : "Production URL from GitHub deployment status"}
            </p>
          </div>
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
            >
              Open live site <ArrowUpRight className="h-4 w-4" />
            </a>
          ) : (
            s.isOwner && (
              <Button variant="secondary" onClick={() => s.openSettings("General")}>
                Set production URL
              </Button>
            )
          )}
        </div>
        {success && (
          <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-label2">
            <GitCommitHorizontal className="h-4 w-4" />
            <span className="font-mono">{success.sha.slice(0, 7)}</span> ·{" "}
            {success.author || "GitHub"} ·{" "}
            <time title={new Date(success.created_at).toLocaleString()}>
              {relative(success.created_at)}
            </time>
          </p>
        )}
        <div className="mt-5 overflow-hidden rounded-xl border border-white/8 bg-black/20">
          {image ? (
            <img
              src={image}
              alt={`Latest production screenshot of ${project.name}`}
              className="aspect-[8/5] w-full object-cover object-top"
            />
          ) : (
            <div className="flex aspect-[8/5] flex-col items-center justify-center gap-3 p-6 text-center text-sm text-label2">
              <Image className="h-7 w-7 text-label3" />
              <p>
                {success
                  ? "A captured preview will appear when the screenshot service finishes."
                  : "A screenshot is captured after a successful production deployment."}
              </p>
            </div>
          )}
        </div>
        <p className="mt-2 text-[10px] text-label3">
          Public-site previews are captured with mShots. Protected sites may not provide a preview.
        </p>
      </section>
      <section className="overflow-hidden rounded-[18px] border border-white/10 bg-card">
        <h2 className="border-b border-white/8 p-4 text-sm font-semibold">Recent deployments</h2>
        {deployments.length ? (
          <ul>
            {deployments.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3 border-b border-white/5 px-4 py-3 text-xs last:border-0"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${item.state === "success" ? "bg-done" : item.state === "failure" || item.state === "error" ? "bg-danger" : "bg-label3"}`}
                />
                <span className="w-20 capitalize text-label2">
                  {item.state === "success"
                    ? "Live"
                    : item.state === "pending" || item.state === "in_progress"
                      ? "Deploying"
                      : item.state === "failure" || item.state === "error"
                        ? "Failed"
                        : item.state}
                </span>
                <span className="font-mono">{item.sha.slice(0, 7)}</span>
                <span className="min-w-0 flex-1 truncate text-label2">{item.author}</span>
                <time className="text-label3" title={new Date(item.created_at).toLocaleString()}>
                  {relative(item.created_at)}
                </time>
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open deployment"
                    className="rounded p-1 text-accent"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-label2">
            No production deployments have been reported by GitHub yet.
          </p>
        )}
      </section>
    </div>
  );
}

function ProjectFlow({ project }: { project: Project }) {
  const s = useStore(),
    database = useDatabase(),
    type = effectiveProjectType(project.project_type),
    tabs = flowTabs(type),
    [tab, setTab] = useState(tabs[0]),
    { snapshot, setSnapshot, deployments, error, loading, refresh } = useProjectFlow(
      project.id,
      s.live,
    );
  const [selected, setSelected] = useState<FlowNode | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [paste, setPaste] = useState(false),
    [draft, setDraft] = useState(""),
    [copyFallback, setCopyFallback] = useState(""),
    [privateAccess, setPrivateAccess] = useState(false);
  useEffect(() => {
    if (!tabs.includes(tab)) setTab(tabs[0]);
    setSelected(null);
  }, [type, tab]);
  const kind = tab === "Scenes" ? "scenes" : "flow",
    handwritten = ["User flow", "Screen flow", "Game flow", "Scenes"].includes(tab),
    liveTab = tab === "Live site" || tab === "Live build";
  const source = snapshot?.mermaid?.[kind] || snapshot?.manual_sources?.[kind] || "",
    file = `docs/${kind}.mmd`,
    template = starterMermaid(type, kind === "scenes"),
    graph =
      snapshot?.graphs?.[
        tab === "Database" ? "database" : tab === "Architecture" ? "architecture" : "pages"
      ] ?? EMPTY;
  const tasks = useMemo(
    () =>
      selected
        ? linkedFlowTasks(
            selected,
            s.tasks.filter((task) => task.project === project.id),
          )
        : [],
    [selected, s.tasks, project.id],
  );
  const copy = async (value: string) => {
    if (await copyToClipboard(value)) s.toast("Copied");
    else setCopyFallback(value);
  };
  const sync = useCallback(
    async (configure = false) => {
      if (!s.live) {
        setMessage("GitHub sync becomes available when Supabase is connected.");
        return;
      }
      setBusy(true);
      setMessage("");
      try {
        const result = await invokeFlow(
          project.id,
          configure || snapshot?.repo !== project.repo ? "configure" : "sync",
          configure || snapshot?.repo !== project.repo ? database.session?.provider_token : null,
        );
        if (result.message) setMessage(result.message);
        await refresh();
      } catch (cause) {
        setMessage(cause instanceof Error ? cause.message : "Could not sync this project.");
      } finally {
        setBusy(false);
      }
    },
    [project.id, project.repo, snapshot?.repo, database.session?.provider_token, s.live, refresh],
  );
  useEffect(() => {
    if (!s.isOwner || !database.session?.provider_token) return;
    const pending = sessionStorage.getItem("devug.flow.authorize");
    if (pending !== project.id) return;
    sessionStorage.removeItem("devug.flow.authorize");
    void sync(true);
  }, [project.id, s.isOwner, database.session?.provider_token, sync]);
  const authorize = async () => {
    if (!supabase) return;
    captureAuthDestination(window.location.href);
    sessionStorage.setItem("devug.flow.authorize", project.id);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: {
        scopes: privateAccess ? "repo admin:repo_hook" : "public_repo admin:repo_hook",
        redirectTo: authRedirectUrl(),
      },
    });
    if (error) setMessage("Could not start GitHub authorization. Please try again.");
  };
  const saveSource = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (s.live) {
        await teamRpc("set_devug_flow_source", {
          p_project: project.id,
          p_kind: kind,
          p_source: draft,
        });
        await refresh();
      } else
        setSnapshot((previous) => ({
          ...previous,
          project_id: project.id,
          repo: project.repo,
          branch: "",
          sha: "",
          commit_message: "",
          synced_at: null,
          graphs: previous?.graphs ?? {},
          mermaid: previous?.mermaid ?? {},
          manual_sources: { ...previous?.manual_sources, [kind]: draft },
          status: "idle",
          error: null,
          webhook_ready: false,
        }));
      setPaste(false);
      s.toast("Flow saved");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not save this flow.");
    } finally {
      setBusy(false);
    }
  };
  const syncing = busy || snapshot?.status === "syncing";
  return (
    <div className="space-y-5">
      <PageHeader
        title="Flow"
        sub={
          <span className="flex flex-wrap items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5" />
            {snapshot?.synced_at ? (
              <>
                Synced from {snapshot.branch} ·{" "}
                <span className="font-mono">{snapshot.sha.slice(0, 7)}</span> ·{" "}
                <time title={new Date(snapshot.synced_at).toLocaleString()}>
                  {relative(snapshot.synced_at)}
                </time>
              </>
            ) : (
              "How this project works"
            )}
          </span>
        }
        actions={
          project.repo ? (
            <Button
              variant="secondary"
              disabled={syncing || (!s.isOwner && snapshot?.repo !== project.repo)}
              onClick={() => void sync()}
            >
              <RefreshCw
                className={`h-4 w-4 ${syncing ? "animate-spin motion-reduce:animate-none" : ""}`}
              />
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
          ) : undefined
        }
      />
      {project.repo && s.isOwner && (!snapshot?.webhook_ready || snapshot?.status === "error") && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/8 bg-white/[.025] p-3 text-xs text-label2">
          <span className="min-w-[180px] flex-1">
            {snapshot?.webhook_ready
              ? "Reconnect GitHub if repository access has changed."
              : "Automatic push sync needs GitHub hook permission."}
          </span>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={privateAccess}
              onChange={(event) => setPrivateAccess(event.target.checked)}
            />
            Include private repos
          </label>
          <Button size="sm" variant="secondary" onClick={() => void authorize()}>
            Authorize GitHub sync
          </Button>
        </div>
      )}
      {(message || error || snapshot?.error) && (
        <p
          role="status"
          className="rounded-xl border border-white/10 bg-white/[.025] p-3 text-sm text-label2"
        >
          {message || error || snapshot?.error}
        </p>
      )}
      <div
        className="flex gap-1 overflow-x-auto border-b border-white/8 pb-2"
        role="tablist"
        aria-label="Project flow views"
      >
        {tabs.map((value) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === value}
            key={value}
            onClick={() => setTab(value)}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm ${tab === value ? "bg-white/10 text-white" : "text-label2 hover:bg-white/5"}`}
          >
            {value}
          </button>
        ))}
      </div>
      {liveTab ? (
        <LiveSite project={project} deployments={deployments} />
      ) : loading ? (
        <p className="p-8 text-sm text-label2">Loading saved flow…</p>
      ) : (
        <>
          {!project.repo && (
            <section className="flex flex-wrap items-center gap-4 rounded-[18px] border border-white/10 bg-card p-5">
              <Workflow className="h-7 w-7 text-accent" />
              <div className="min-w-[180px] flex-1">
                <h2 className="text-sm font-semibold">
                  Connect a GitHub repo to generate your flow
                </h2>
                <p className="mt-1 text-xs text-label2">You can also paste a Mermaid flow below.</p>
              </div>
              {s.isOwner && (
                <Button variant="secondary" onClick={() => s.openSettings("General")}>
                  Connect
                </Button>
              )}
            </section>
          )}
          {(handwritten || !project.repo) && source ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-label2">
                <span className="font-mono">
                  {snapshot?.mermaid?.[kind] ? file : "Pasted Mermaid fallback"}
                </span>
                {!snapshot?.mermaid?.[kind] && (
                  <button
                    type="button"
                    className="text-accent"
                    onClick={() => {
                      setDraft(source);
                      setPaste(true);
                    }}
                  >
                    Edit flow
                  </button>
                )}
              </div>
              <Suspense fallback={<p className="p-8 text-sm text-label2">Opening flow canvas…</p>}>
                <MermaidCanvas
                  source={source}
                  file={snapshot?.mermaid?.[kind] ? file : ""}
                  onSelect={setSelected}
                />
              </Suspense>
            </>
          ) : handwritten || !project.repo ? (
            <section className="space-y-4 rounded-[18px] border border-white/10 bg-card p-6">
              <FileCode2 className="h-7 w-7 text-label3" />
              <h2 className="text-base font-semibold">
                Add {file} to your repo to show your flow here
              </h2>
              <p className="text-sm text-label2">
                This diagram updates after pushes to the default branch. Paste a Mermaid flow to use
                a saved fallback.
              </p>
              <pre className="overflow-auto rounded-xl bg-[#0E0E10] p-4 font-mono text-xs leading-relaxed text-label2">
                {template}
              </pre>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void copy(template)}>
                  <Copy className="h-4 w-4" />
                  Copy template
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void copy(
                      kind === "scenes"
                        ? "Read this codebase and write docs/scenes.mmd as a Mermaid flowchart of the main game scenes."
                        : "Read this codebase and write docs/flow.mmd as a Mermaid flowchart of the main user flow.",
                    )
                  }
                >
                  Copy Codex prompt
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setDraft(source || template);
                    setPaste(true);
                  }}
                >
                  Paste Mermaid
                </Button>
              </div>
            </section>
          ) : graph.nodes.length ? (
            <FlowCanvas graph={graph} onSelect={setSelected} />
          ) : (
            <section className="rounded-[18px] border border-white/10 bg-card p-8 text-center">
              <Workflow className="mx-auto mb-4 h-8 w-8 text-label3" />
              <h2 className="font-semibold">
                {snapshot?.synced_at
                  ? "No nodes detected for this view"
                  : "Generate your project flow"}
              </h2>
              <p className="mt-2 text-sm text-label2">
                {snapshot?.synced_at
                  ? "The analyzer could not find static routes or tables for this view."
                  : "Sync the connected repository to build and save its diagram."}
              </p>
            </section>
          )}
          {!handwritten && project.repo && graph.warnings?.length ? (
            <ul className="space-y-1 text-xs text-label3">
              {graph.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
          <p className="flex flex-wrap items-center gap-1 text-[11px] text-label3">
            Drag to pan · <Shortcut keys={["Ctrl"]} /> + scroll to zoom · use the canvas controls to
            fit the view
          </p>
        </>
      )}
      {selected && (
        <aside
          role="dialog"
          aria-label={`${selected.label} info`}
          className="fixed right-4 bottom-5 z-40 w-[320px] max-w-[calc(100vw-32px)] rounded-[18px] border border-white/10 bg-[#1C1C1E] p-5 shadow-2xl"
        >
          <div className="mb-4 flex items-start gap-3">
            <h2 className="min-w-0 flex-1 break-words text-sm font-semibold">{selected.label}</h2>
            <button type="button" aria-label="Close node info" onClick={() => setSelected(null)}>
              <X className="h-4 w-4 text-label2" />
            </button>
          </div>
          <p className="break-all font-mono text-xs text-label2">
            {selected.file || "Pasted flow node"}
          </p>
          {selected.file && project.repo && (
            <a
              href={`https://github.com/${project.repo}/blob/${encodeURIComponent(snapshot?.branch || "HEAD")}/${selected.file.split("/").map(encodeURIComponent).join("/")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xs text-accent"
            >
              Open on GitHub <ArrowUpRight className="h-3 w-3" />
            </a>
          )}
          <h3 className="mt-5 mb-2 text-xs font-medium text-label2">Linked tasks</h3>
          {tasks.length ? (
            <ul className="max-h-48 space-y-2 overflow-auto">
              {tasks.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => s.openTask(task.id)}
                    className="text-left text-xs hover:text-accent"
                  >
                    <span className="mr-1.5 font-mono text-label3">{task.id}</span>
                    {task.title}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-label3">No task title or remarks mentions this node yet.</p>
          )}
        </aside>
      )}
      <Modal
        open={paste}
        onClose={() => setPaste(false)}
        title="Paste Mermaid flow"
        width={700}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPaste(false)}>
              Cancel
            </Button>
            <Button
              disabled={busy || !draft.trim() || draft.length > 50000}
              onClick={() => void saveSource()}
            >
              Save flow
            </Button>
          </>
        }
      >
        <Textarea
          aria-label="Mermaid source"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-h-[280px] font-mono text-xs"
          maxLength={50000}
        />
        <p className="mt-3 text-xs text-label2">
          Saved for this project. A matching Mermaid file from GitHub takes precedence.
        </p>
      </Modal>
      <Modal open={!!copyFallback} onClose={() => setCopyFallback("")} title="Copy text">
        <Textarea
          value={copyFallback}
          readOnly
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-48 font-mono text-xs"
        />
        <p className="mt-3 text-xs text-label2">Select all and copy with Ctrl C.</p>
      </Modal>
    </div>
  );
}
export default function Flow() {
  const s = useStore(),
    project = s.currentProject;
  if (project && !hasProjectFlow(project.project_type)) return null;
  return project && s.canAccess(project.id) ? (
    <ProjectFlow key={project.id} project={project} />
  ) : (
    <p className="p-8 text-sm text-label2">You don't have access to this project.</p>
  );
}
