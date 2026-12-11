import type { Task } from "../data";

export type BoardQuickView = "All" | "Today" | "Overdue" | "My tasks";
export interface BoardMemberFilter {
  view: BoardQuickView;
  people: string[];
}
export function isMyTasksFilter(state: BoardMemberFilter, me: string): boolean {
  return state.view === "My tasks" || (state.people.length === 1 && state.people[0] === me);
}
export function toggleBoardMember(
  state: BoardMemberFilter,
  id: string,
  me: string,
): BoardMemberFilter {
  if (id === me) return { view: isMyTasksFilter(state, me) ? "All" : "My tasks", people: [] };
  return {
    view: state.view === "My tasks" ? "All" : state.view,
    people: state.people.includes(id)
      ? state.people.filter((person) => person !== id)
      : [...state.people.filter((person) => person !== me), id],
  };
}
export function selectBoardQuickView(
  state: BoardMemberFilter,
  view: BoardQuickView,
): BoardMemberFilter {
  return { view, people: view === "My tasks" ? [] : state.people };
}
export function countMyBoardTasks(
  tasks: readonly Pick<Task, "id" | "title" | "type" | "assignee">[],
  me: string,
  query: string,
  types: readonly string[],
): number {
  const search = query.trim().toLowerCase();
  return tasks.filter(
    (task) =>
      task.assignee === me &&
      (!types.length || types.includes(task.type)) &&
      (!search || `${task.id} ${task.title}`.toLowerCase().includes(search)),
  ).length;
}
