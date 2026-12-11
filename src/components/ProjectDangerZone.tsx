import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, LoaderCircle, Trash2 } from "lucide-react";
import { ME, type Project } from "../data";
import { useDatabase } from "../database";
import { useStore } from "../store";
import { Button, Field, GithubIcon as Github, Input, Modal } from "../ui";
import { teamRpc } from "../lib/team";
import { supabase } from "../lib/supabase";
import { authRedirectUrl, captureAuthDestination } from "../lib/auth-return";
import {
  DELETE_RETURN_KEY,
  deleteProjectFiles,
  pendingDeletion,
  type DeleteInfo,
} from "../lib/project-deletion";

const counts: [string, string][] = [
  ["tasks", "Tasks"],
  ["bugs", "Bugs"],
  ["changelog", "Changelog entries"],
  ["prompts", "Prompt Vault prompts"],
  ["daily_updates", "Daily updates"],
  ["comments", "Comments"],
  ["attachments", "Uploaded files"],
  ["members", "Other members losing access"],
];
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Could not delete this project. Please try again.";

export default function ProjectDangerZone({ project }: { project: Project }) {
  const s = useStore(),
    database = useDatabase();
  const [open, setOpen] = useState(false),
    [typed, setTyped] = useState(""),
    [password, setPassword] = useState("");
  const [info, setInfo] = useState<DeleteInfo | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<"confirm" | "auth" | "verified">("confirm"),
    [challenge, setChallenge] = useState("");
  const content = useRef<HTMLDivElement>(null),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const close = useCallback(() => {
    if (busy) return;
    setOpen(false);
    setTyped("");
    setPassword("");
    setError("");
    setStage("confirm");
    setChallenge("");
    sessionStorage.removeItem(DELETE_RETURN_KEY);
  }, [busy]);
  useEffect(() => {
    const pending = pendingDeletion();
    if (pending?.project === project.id && pending.actor === ME && s.live) {
      setChallenge(pending.challenge);
      setStage("verified");
      setOpen(true);
    }
  }, [project.id, s.live]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      try {
        if (!s.live) {
          setInfo(null);
          return;
        }
        const result = await teamRpc<DeleteInfo>("devug_project_delete_info", {
          p_project: project.id,
        });
        if (active) setInfo(result);
      } catch (cause) {
        if (active) setError(message(cause));
      }
    };
    void load();
    const timer = setInterval(() => {
      void load();
    }, 3000);
    const before = document.activeElement as HTMLElement | null;
    const focus = setTimeout(
      () => content.current?.querySelector<HTMLInputElement>("input")?.focus(),
      100,
    );
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const panel = content.current?.closest('[role="dialog"]');
      const elements = [
        ...(panel?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled),a[href]",
        ) ?? []),
      ].filter((item) => item.getClientRects().length);
      const first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(focus);
      document.removeEventListener("keydown", trap);
      before?.focus();
    };
  }, [open, project.id, s.live]);
  if (!s.isOwner) return null;
  const expected = info?.name ?? project.name,
    matches = typed === expected;
  const prepare = async () => {
    if (!matches || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!s.live)
        throw new Error("Permanent deletion is available only in your signed-in workspace.");
      await database.writer?.flush();
      const result = await teamRpc<{ challenge: string; error?: string }>(
        "prepare_devug_project_delete",
        { p_project: project.id, p_name: typed },
      );
      if (result.error) throw new Error(result.error);
      setChallenge(result.challenge);
      setStage("auth");
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };
  const attempt = async () => {
    const result = await teamRpc<{ error?: string }>("devug_project_delete_auth_attempt", {
      p_challenge: challenge,
    });
    if (result.error) throw new Error(result.error);
  };
  const authenticate = async (github: boolean) => {
    if (busy || !supabase) return;
    setBusy(true);
    setError("");
    try {
      await attempt();
      if (github) {
        sessionStorage.setItem(
          DELETE_RETURN_KEY,
          JSON.stringify({ project: project.id, actor: ME, challenge, created: Date.now() }),
        );
        captureAuthDestination("/home");
        const result = await supabase.auth.signInWithOAuth({
          provider: "github",
          options: { redirectTo: authRedirectUrl() },
        });
        if (result.error) throw result.error;
      } else {
        const result = await supabase.auth.signInWithPassword({
          email: database.session?.user.email ?? "",
          password,
        });
        setPassword("");
        if (result.error) throw new Error("Could not verify your password. Please try again.");
        if (result.data.user.id !== ME) throw new Error("Sign in with the project owner account.");
        setStage("verified");
      }
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };
  const finish = async () => {
    if (!matches || busy || !challenge) return;
    setBusy(true);
    setError("");
    try {
      await database.writer?.flush();
      await deleteProjectFiles(challenge, project.id, typed);
      // Reuse the writer's conflict-safe server-mutation adoption, so stale
      // local state can never write the deleted project back into the document.
      await s.importMutation("finish_devug_project_delete", {
        p_challenge: challenge,
        p_project: project.id,
        p_name: typed,
      });
      sessionStorage.removeItem(DELETE_RETURN_KEY);
      s.setProject("");
      s.setSettingsSection(null);
      s.go("home");
      s.toast(`Project ${expected} was deleted`);
    } catch (cause) {
      if (alive.current) setError(message(cause));
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const download = () => {
    const doc = s.document;
    const data = {
      project,
      tasks: doc.tasks.filter((item) => item.project === project.id),
      prompts: doc.prompts.filter((item) => item.project === project.id),
      daily_updates: doc.checkins.filter((item) => item.project === project.id),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${project.prefix}-project-data.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <section className="mt-5 space-y-3 pb-6" aria-label="Danger zone">
        <h3 className="text-sm font-semibold text-danger">Danger zone</h3>
        <div className="rounded-xl border border-danger/50 p-4">
          <h4 className="text-sm font-semibold">Delete this project</h4>
          <p className="mt-1 text-sm text-label2">
            Once you delete a project, there is no going back. Please be certain.
          </p>
          <Button
            type="button"
            variant="danger"
            className="mt-4 border border-danger/40"
            onClick={() => {
              setOpen(true);
              setError("");
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete this project
          </Button>
        </div>
      </section>
      <Modal
        open={open}
        onClose={close}
        closeOnOutside={!typed && !busy}
        title="Are you absolutely sure?"
        width={540}
        maxHeight="86vh"
        footer={
          <Button type="button" variant="ghost" disabled={busy} onClick={close}>
            Cancel
          </Button>
        }
      >
        <div ref={content} className="space-y-5">
          <div className="flex gap-3 rounded-xl border border-danger/35 bg-danger/10 p-3 text-sm text-danger">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p>This action cannot be undone.</p>
          </div>
          <p className="text-sm text-label2">
            Permanently delete{" "}
            <strong className="select-none text-white" onCopy={(event) => event.preventDefault()}>
              {expected}
            </strong>{" "}
            and its project data:
          </p>
          {info ? (
            <dl className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs">
              {counts.map(([key, label]) => (
                <div key={key} className="flex justify-between gap-2">
                  <dt className="text-label2">{label}</dt>
                  <dd className="font-mono">{info.counts[key] ?? 0}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-label2">
              {s.live
                ? "Loading current project counts…"
                : "Preview mode cannot delete real projects."}
            </p>
          )}
          <p className="text-xs text-label3">
            Changelog entries are generated from completed tasks. Uploaded files include attachments
            and deployment previews. Connected GitHub repositories are not deleted. Only the link to
            this project is removed.
          </p>
          {!!info?.counts.unscoped_updates && (
            <p className="text-xs text-label2">
              Older daily updates without an identifiable project are retained so another project's
              data is not deleted.
            </p>
          )}
          {info?.deleting && (
            <p role="status" className="text-sm text-danger">
              Deletion was started. The project is locked while cleanup finishes. Verify your
              identity to resume.
            </p>
          )}
          <button
            type="button"
            className="flex items-center gap-2 text-xs text-accent hover:underline"
            onClick={download}
          >
            <Download className="h-4 w-4" />
            Download project data (JSON) before deleting
          </button>
          <Field
            label={
              <>
                Please type <strong className="select-none">{expected}</strong> to confirm.
              </>
            }
          >
            <Input
              autoComplete="off"
              spellCheck={false}
              aria-label="Confirm project name"
              aria-describedby="delete-state"
              value={typed}
              disabled={busy}
              onChange={(event) => setTyped(event.target.value)}
              onPaste={(event) => event.preventDefault()}
              onDrop={(event) => event.preventDefault()}
            />
          </Field>
          {stage === "auth" && (
            <div className="space-y-3 rounded-xl border border-white/10 p-4">
              <p className="text-sm font-medium">Verify your identity</p>
              <p className="text-xs text-label2">
                Sign in again as the Owner. Verification expires after 5 minutes.
              </p>
              {database.session?.user.identities?.some(
                (identity) => identity.provider === "github",
              ) && (
                <Button
                  type="button"
                  className="w-full"
                  disabled={busy || !matches}
                  onClick={() => {
                    void authenticate(true);
                  }}
                >
                  <Github className="h-4 w-4" />
                  Verify with GitHub
                </Button>
              )}
              <Field label="Owner password">
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  disabled={busy}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void authenticate(false);
                    }
                  }}
                />
              </Field>
              <Button
                type="button"
                className="w-full"
                disabled={busy || !password || !matches}
                onClick={() => {
                  void authenticate(false);
                }}
              >
                Verify password
              </Button>
            </div>
          )}
          {stage === "verified" && (
            <p className="text-xs text-label2">
              Your fresh sign-in will be checked by the server. Confirm the project name and delete
              below.
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
            >
              {error}
              {/fresh sign-in|expired/i.test(error) && (
                <button
                  type="button"
                  className="mt-2 block underline"
                  disabled={busy}
                  onClick={() => {
                    setStage("confirm");
                    setChallenge("");
                    setError("");
                  }}
                >
                  Verify identity again
                </button>
              )}
            </p>
          )}
          <p id="delete-state" role="status" aria-live="polite" className="text-xs text-label3">
            {busy
              ? "Please wait. Keep this window open."
              : !matches
                ? "Enter the exact project name to enable deletion."
                : stage === "auth"
                  ? "Verify your identity to continue."
                  : "Project name matches."}
          </p>
          {stage !== "auth" && (
            <Button
              type="button"
              variant="danger"
              className="w-full !bg-danger !text-white hover:!bg-danger/85"
              disabled={!s.live || !info || !matches || busy}
              onClick={() => {
                void (stage === "verified" ? finish() : prepare());
              }}
            >
              {busy ? (
                <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              {busy ? "Deleting…" : "Delete this project"}
            </Button>
          )}
        </div>
      </Modal>
    </>
  );
}
