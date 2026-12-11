import { supabase } from "./supabase";
export async function invokeFlow(
  project: string,
  action: "configure" | "sync",
  token?: string | null,
) {
  if (!supabase) throw new Error("Connect Supabase to sync project flows.");
  const { data, error } = await supabase.functions.invoke("project-flow-sync", {
    body: { project, action, ...(token ? { token } : {}) },
  });
  if (error) {
    let message = "Could not sync this repository.";
    try {
      message = (await error.context.json()).message ?? message;
    } catch {}
    throw new Error(message);
  }
  return data as { syncing: boolean; webhook_ready?: boolean; message?: string | null };
}
