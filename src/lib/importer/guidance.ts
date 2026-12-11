import { parseSource } from "./parse";
import type { ImportConfig, ImportField } from "./types";

export const LIST_EXAMPLE =
  "## To Do\n- Build login page\n  Users can sign in with email\n- [x] Set up the repository";
export const CSV_EXAMPLE =
  "title,type,priority,remarks\nBuild login page,Feature,High,Users can sign in with email\nFix broken button,Bug,Medium,Button works on every page\nPolish mobile layout,Improvement,Low,Pages work well on small screens";
export const CSV_PLACEHOLDER = CSV_EXAMPLE.split("\n").slice(0, 3).join("\n");
export const allowedValues = (config: ImportConfig, key: string) =>
  config.fields.find((field) => field.key === key)?.options?.map((option) => option.label) ?? [];
export function detectImport(text: string, config: ImportConfig): string {
  if (!text.trim()) return "";
  try {
    const source = parseSource(text, config);
    if (!source.rows.length) return "";
    if (source.format === "Plain list")
      return `Detected: ${/^\s*(?:[-*+]\s|\d+[.)]\s|\[[ xX]\])/m.test(text) ? "bullet list" : "plain list"}, ${source.rows.length} ${source.rows.length === 1 ? "item" : "items"}`;
    return `Detected: ${source.format}, ${source.rows.length} ${source.rows.length === 1 ? "row" : "rows"}, ${source.headers.length} columns`;
  } catch {
    return "";
  }
}
export function buildImportPrompt(config: ImportConfig, description: string, project: string) {
  const text = description.trim();
  if (text.length < 10)
    throw new Error("Describe what you want to build in at least 10 characters first.");
  // Source grouping is deliberately not a new model field. It is reviewed in
  // column mapping, just like any other supplied group column.
  const fields =
    config.entity === "task"
      ? [config.list.title, "type", "priority", config.list.detail].filter(
          (key): key is string => !!key && config.fields.some((field) => field.key === key),
        )
      : config.fields.map((field) => field.key);
  const headers = fields.map((key) =>
    config.fields
      .find((field) => field.key === key)!
      .label.toLowerCase()
      .replace(/ /g, "_"),
  );
  if (config.entity === "task") headers.push("phase");
  return [
    `You are helping me prepare a bulk import for ${JSON.stringify(config.label)} in DeVug${project ? `, project ${JSON.stringify(project)}` : ""}.`,
    "",
    "Here is what I need:",
    text,
    "",
    "If the description above is empty or unclear, ask me one short question instead of returning only the header row.",
    "Otherwise return ONLY a CSV inside one code block, with this exact header row:",
    headers.join(","),
    "",
    "Field rules:",
    ...fields.map((key) => {
      const field = config.fields.find((item) => item.key === key)!;
      const header = field.label.toLowerCase().replace(/ /g, "_");
      return `- ${header}: ${field.required && !field.defaultValue ? "required" : "optional"}${field.options?.length ? `, allowed values: ${field.options.map((option) => option.value).join(", ")}` : ""}${field.type === "longtext" ? "; explain what done means for this record" : ""}.`;
    }),
    ...(config.entity === "task"
      ? [
          "- phase: optional source group name, such as Phase 1: Setup. This is not a stored task field; I will map or ignore this column during review.",
        ]
      : []),
    "",
    "Format rules:",
    "- One record per row. The first row is the header.",
    "- Put any value containing a comma or double quote inside double quotes; escape embedded double quotes by doubling them.",
    "- Do not use line breaks inside a value.",
    "- Use only the allowed values above, spelled exactly.",
    "- Order the rows in the sequence they should be done.",
    "- Return at least 5 rows when the description allows it.",
    `- Maximum ${config.maxRows} rows.`,
    "- No text before or after the code block.",
  ].join("\n");
}
export function explainImportError(message: string) {
  if (/No records found|No rows/.test(message))
    return "We couldn't find any rows. Put each task on its own line, or check your column mapping. You can also use the AI helper.";
  if (/Invalid quoted|closing quote/.test(message))
    return "A CSV value has mismatched double quotes. Close each quoted value and escape an embedded quote as two double quotes, then parse again.";
  if (/unique/.test(message))
    return "Two columns have the same name. Give each column a unique heading, then parse again.";
  if (/JSON array/.test(message))
    return 'This JSON could not be read. Use an array of objects, for example [{"title":"Build login page"}], then parse again.';
  if (/File too large|Max 2 MB/.test(message))
    return "This import is larger than 2 MB. Split it into smaller files, then upload again.";
  if (/Use \.csv/.test(message))
    return "This file type is not supported. Upload .csv, .tsv, .txt, .md, .json or .xlsx instead.";
  if (/Map all required/.test(message))
    return "A required field has not been mapped. Choose its source column in the mapping table, then preview again.";
  return /[.!?]$/.test(message) ? message : `${message}. Check your data and try again.`;
}
export function explainFieldError(field: ImportField, value: string, error: string, row: number) {
  if (field.type === "enum" && error.startsWith("Unmatched"))
    return `Row ${row} has an unknown ${field.label.toLowerCase()} '${value}'. Allowed: ${field.options?.map((option) => option.label).join(", ")}. Fix it in the preview.`;
  if (field.type === "relation" && error.startsWith("Unmatched"))
    return `Row ${row}: '${value}' does not match an available ${field.label.toLowerCase()}. Choose one from the dropdown, or leave it unassigned if optional.`;
  if (error === "Required field.")
    return `Row ${row} is missing ${field.label.toLowerCase()}. Fill it in before selecting this row.`;
  return `Row ${row}, ${field.label.toLowerCase()}: ${error} Fix it in the preview.`;
}
