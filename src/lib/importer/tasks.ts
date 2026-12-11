import { useRef } from "react";
import { ME, type Task, type Status, type Priority, type TaskType } from "../../data";
import { useStore } from "../../store";
import { TASK_FIELDS } from "../task-schema";
import { buildTasks, type NewTask } from "../task-creation";
import type { ImportConfig, ImportResult, ImportValues } from "./types";
export function useTaskImportConfig(): ImportConfig {
  const s = useStore(),
    previewBatches = useRef(
      new Map<string, { ids: string[]; expires: number; result: ImportResult }>(),
    ),
    project = s.currentProject;
  const values = (task: Task): ImportValues =>
    Object.fromEntries(
      TASK_FIELDS.map((field) => [field.key, String(task[field.key as keyof Task] ?? "")]),
    );
  return {
    entity: "task",
    label: "tasks",
    fields: TASK_FIELDS.map((field) =>
      field.key === "assignee"
        ? {
            ...field,
            options: s.team.map((member) => ({
              value: member.id,
              label: member.name,
              aliases: [member.handle, `@${member.handle}`],
            })),
          }
        : field,
    ),
    duplicateKey: ["title"],
    maxRows: 100,
    canCreate: !!project && s.canAccess(project.id),
    existing: s.tasks.filter((task) => task.project === project?.id).map(values),
    list: {
      title: "title",
      detail: "description",
      groupField: "status",
      checkbox: { field: "status", on: "Done", off: "To Do" },
    },
    createBatch: async (rows, importId) => {
      if (!project || !s.canAccess(project.id)) throw new Error("Project access denied.");
      if (s.live)
        return s.importMutation<ImportResult>("import_devug_records", {
          p_entity: "task",
          p_project: project.id,
          p_rows: rows,
          p_import_id: importId,
        });
      const previous = previewBatches.current.get(importId);
      if (previous) return previous.result;
      const inputs: NewTask[] = rows.map(({ values: row }) => ({
        project: project.id,
        title: row.title,
        description: row.description,
        type: row.type as TaskType,
        status: row.status as Status,
        priority: row.priority as Priority,
        assignee: row.assignee || undefined,
        due: row.due,
        importId,
        ...(row.type === "Bug" ? { severity: "High", steps: [] } : {}),
      }));
      const tasks = buildTasks(
          inputs,
          s.allTasks,
          s.projects,
          ME,
          new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        ),
        result = {
          importId,
          created: tasks.map((task, index) => ({ key: rows[index].key, id: task.id })),
          failed: [],
        };
      s.setTasks((current) => [...current, ...tasks]);
      previewBatches.current.set(importId, {
        ids: tasks.map((task) => task.id),
        expires: Date.now() + 30000,
        result,
      });
      return result;
    },
    undo: async (importId) => {
      if (s.live) {
        await s.importMutation("undo_devug_import", { p_import_id: importId });
        return;
      }
      const batch = previewBatches.current.get(importId);
      if (!batch || Date.now() > batch.expires) throw new Error("Undo expired after 30 seconds.");
      s.setTasks((tasks) => tasks.filter((task) => !batch.ids.includes(task.id)));
      previewBatches.current.delete(importId);
    },
  };
}
