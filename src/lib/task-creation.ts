import type { Project, Task } from "../data";
import { completionFields } from "./task-completion";
export type NewTask = Omit<Task, "id" | "commits" | "comments" | "activity" | "reporter">;
/** Shared by New task and bulk import; existing task fields and numbering only. */
export function buildTasks(
  inputs: readonly NewTask[],
  existing: readonly Task[],
  projects: readonly Project[],
  actor: string,
  date: string,
): Task[] {
  const next = [...existing],
    created: Task[] = [];
  for (const input of inputs) {
    const prefix = projects.find((project) => project.id === input.project)?.prefix ?? "DVG";
    const numbers = next
      .filter((task) => task.id.startsWith(`${prefix}-`))
      .map((task) => Number(task.id.slice(prefix.length + 1)))
      .filter(Number.isFinite);
    const task: Task = {
      ...input,
      title: input.title.trim(),
      ...completionFields(input, input.status === "Done", actor, date),
      id: `${prefix}-${numbers.length ? Math.max(...numbers) + 1 : 1}`,
      reporter: actor,
      commits: [],
      comments: [],
      activity: [
        { id: crypto.randomUUID(), who: actor, text: "created this task", when: "just now" },
      ],
    };
    created.push(task);
    next.push(task);
  }
  return created;
}
