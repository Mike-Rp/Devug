import { useEffect, useState } from "react";
import { FolderX } from "lucide-react";
import { useStore } from "../store";
import { supabase } from "../lib/supabase";
import { Button } from "../ui";
import { readPreference } from "../lib/preferences";

/** The retained audit row distinguishes deletion from ordinary access removal,
 * including after the session provider has discarded a removed member's cache. */
export function useDeletedProject() {
  const s = useStore();
  const [deleted, setDeleted] = useState<{ project_id: string; name: string } | null>(null);
  const selected = s.live ? readPreference("sessionStorage", "devug.current-project") : null;
  useEffect(() => {
    let active = true;
    setDeleted(null);
    if (!s.live || !selected || selected.startsWith("workspace:") || s.projects.some((project) => project.id === selected) || !supabase)
      return;
    void supabase
      .from("devug_deleted_projects")
      .select("project_id,name")
      .eq("project_id", selected)
      .maybeSingle()
      .then(({ data }) => {
        if (active && data) setDeleted(data);
      });
    return () => {
      active = false;
    };
  }, [s.live, s.projects, selected]);
  return deleted;
}
export default function DeletedProject({ name }: { name: string }) {
  const s = useStore();
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 text-center">
      <FolderX className="h-10 w-10 text-label3" />
      <h1 className="text-2xl font-semibold">This project no longer exists</h1>
      <p className="text-sm text-label2">{name} was permanently deleted by its Owner.</p>
      <Button
        onClick={() => {
          s.setProject(s.myProjects[0]?.id ?? "");
          s.go("home");
        }}
      >
        Back to Home
      </Button>
    </section>
  );
}
