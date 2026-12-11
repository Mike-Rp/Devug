import { STATUSES, PRIORITIES, TYPES } from "../data";
import type { ImportField } from "./importer/types";
const options = (values: string[], aliases: Record<string, string[]> = {}) =>
  values.map((value) => ({ value, label: value, aliases: aliases[value] }));
/** Field metadata shared by the existing create form and the importer. */
export const TASK_FIELDS: ImportField[] = [
  {
    key: "title",
    label: "Title",
    type: "text",
    required: true,
    minLength: 3,
    maxLength: 500,
    aliases: ["task", "task name", "name"],
    example: "Build login page",
  },
  {
    key: "description",
    label: "Remarks",
    type: "longtext",
    aliases: ["description", "notes", "context"],
    maxLength: 50000,
    example: "Add validation and loading states.",
  },
  {
    key: "type",
    label: "Type",
    type: "enum",
    required: true,
    options: options(TYPES),
    defaultValue: "Feature",
    example: "Feature",
  },
  {
    key: "status",
    label: "Status",
    type: "enum",
    required: true,
    options: options(STATUSES, {
      "To Do": ["todo", "to-do", "open", "backlog"],
      "In Progress": ["in-progress", "doing", "wip"],
      Review: ["in review"],
      Done: ["completed", "complete", "fixed"],
    }),
    defaultValue: "To Do",
    aliases: ["column", "state"],
    example: "To Do",
  },
  {
    key: "priority",
    label: "Priority",
    type: "enum",
    required: true,
    options: options(PRIORITIES, {
      Urgent: ["critical"],
      High: ["hi"],
      Medium: ["med", "normal"],
      Low: ["lo"],
    }),
    defaultValue: "Medium",
    example: "Medium",
  },
  {
    key: "assignee",
    label: "Assignee",
    type: "relation",
    aliases: ["assigned to", "owner"],
    example: "",
  },
  {
    key: "due",
    label: "Due date",
    type: "date",
    aliases: ["due date", "deadline"],
    example: "2026-12-31",
  },
];
export const taskField = (key: string) => TASK_FIELDS.find((field) => field.key === key)!;
