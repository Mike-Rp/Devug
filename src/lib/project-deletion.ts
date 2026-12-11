import { teamRpc } from "./team";
import { supabase } from "./supabase";

export const DELETE_RETURN_KEY = "devug.delete-project.return";
export interface DeleteReturn {
  project: string;
  actor: string;
  challenge: string;
  created: number;
}
export interface DeleteInfo {
  name: string;
  deleting: boolean;
  counts: Record<string, number>;
}
export function pendingDeletion(): DeleteReturn | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(DELETE_RETURN_KEY) ?? "null");
    if (
      !value ||
      typeof value.project !== "string" ||
      typeof value.actor !== "string" ||
      typeof value.challenge !== "string" ||
      Date.now() - value.created > 15 * 60000
    )
      return null;
    return value;
  } catch {
    return null;
  }
}
export async function deleteProjectFiles(challenge: string, project: string, name: string) {
  const result = await teamRpc<{ files: { bucket: string; path: string }[] }>(
    "begin_devug_project_delete",
    { p_challenge: challenge, p_project: project, p_name: name },
  );
  if (!supabase) throw new Error("Database is not configured.");
  for (const bucket of new Set(result.files.map((file) => file.bucket))) {
    const paths = result.files.filter((file) => file.bucket === bucket).map((file) => file.path);
    for (let offset = 0; offset < paths.length; offset += 100) {
      const { error } = await supabase.storage
        .from(bucket)
        .remove(paths.slice(offset, offset + 100));
      if (error)
        throw new Error(
          "File cleanup failed. The project remains locked. Retry deletion to finish safely.",
        );
    }
  }
}
