import type { ImportConfig, ImportField, ImportValues, SourceData } from "./types";
import { keyOf } from "./parse";
export const IGNORE = "__ignore",
  LABEL = "__label";
export function autoMapping(source: SourceData, config: ImportConfig): Record<string, string> {
  return Object.fromEntries(
    source.headers.map((header) => [
      header,
      config.fields.find((field) =>
        [field.key, field.label, ...(field.aliases ?? [])].some(
          (alias) => keyOf(alias) === keyOf(header),
        ),
      )?.key ?? IGNORE,
    ]),
  );
}
export function normalizeDate(raw: string): string | null {
  if (!raw.trim()) return "";
  const text = raw.trim(),
    iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/),
    us = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const date = iso
    ? `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`
    : us
      ? `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`
      : null;
  if (date) {
    const parsed = new Date(date + "T00:00:00Z");
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
  }
  if (
    !/^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}$/.test(text) &&
    !/^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/.test(text)
  )
    return null;
  const parsed = new Date(text);
  const expectedDay = Number(text.match(/\b\d{1,2}\b/)?.[0]);
  if (parsed.getDate() !== expectedDay) return null;
  return Number.isFinite(parsed.getTime())
    ? `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`
    : null;
}
export function normalizeValue(raw: string, field: ImportField): { value: string; error?: string } {
  const value =
    raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() ||
    field.defaultValue ||
    "";
  if (!value) return { value, error: field.required ? "Required field." : undefined };
  if (field.type === "relation" && !field.required && /^(unassigned|none|null)$/i.test(value))
    return { value: "" };
  if (field.type === "enum" || field.type === "relation") {
    const matches =
      field.options?.filter((option) =>
        [option.value, option.label, ...(option.aliases ?? [])].some(
          (alias) => keyOf(alias.replace(/^@/, "")) === keyOf(value.replace(/^@/, "")),
        ),
      ) ?? [];
    return matches.length === 1
      ? { value: matches[0].value }
      : { value, error: `Unmatched ${field.label.toLowerCase()}: ${value}` };
  }
  if (field.type === "date") {
    const date = normalizeDate(value);
    return date
      ? { value: date }
      : { value, error: "Use a date such as YYYY-MM-DD, MM/DD/YYYY or Dec 31, 2026." };
  }
  if (field.type === "number" && !Number.isFinite(Number(value)))
    return { value, error: "Enter a number." };
  if (field.type === "boolean") {
    if (/^(true|yes|1|x)$/i.test(value)) return { value: "true" };
    if (/^(false|no|0)$/i.test(value)) return { value: "false" };
    return { value, error: "Choose true or false." };
  }
  if (field.minLength && value.length < field.minLength)
    return { value, error: `Minimum ${field.minLength} characters.` };
  if (field.maxLength && value.length > field.maxLength)
    return { value, error: `Maximum ${field.maxLength} characters.` };
  return { value };
}
export interface DraftRecord {
  key: string;
  values: ImportValues;
  selected: boolean;
  duplicate: boolean;
  errors: Record<string, string>;
  failure?: string;
}
export const duplicateValue = (values: ImportValues, config: ImportConfig): string =>
  config.duplicateKey.map((key) => keyOf(values[key] ?? "")).join("|");
export function validateValues(values: ImportValues, config: ImportConfig) {
  const result: ImportValues = {},
    errors: Record<string, string> = {};
  for (const field of config.fields) {
    const normalized = normalizeValue(values[field.key] ?? "", field);
    result[field.key] = normalized.value;
    if (normalized.error) errors[field.key] = normalized.error;
  }
  return { values: result, errors };
}
export function makeDrafts(
  source: SourceData,
  mapping: Record<string, string>,
  config: ImportConfig,
) {
  const seen = new Set<string>(),
    existing = new Set(config.existing.map((values) => duplicateValue(values, config))),
    rows: DraftRecord[] = [];
  let skipped = 0;
  for (const raw of source.rows) {
    if (!Object.values(raw).some((value) => value.trim())) {
      skipped++;
      continue;
    }
    const values: ImportValues = {};
    for (const header of source.headers) {
      let target = mapping[header];
      if (target === LABEL) target = config.labelField ?? IGNORE;
      if (!target || target === IGNORE || !raw[header]?.trim()) continue;
      const field = config.fields.find((field) => field.key === target);
      values[target] =
        values[target] && ["longtext", "tags"].includes(field?.type ?? "")
          ? values[target] + (field?.type === "tags" ? ", " : "\n") + raw[header]
          : raw[header];
    }
    const checked = validateValues(values, config),
      key = duplicateValue(checked.values, config);
    if (key && seen.has(key)) {
      skipped++;
      continue;
    }
    if (key) seen.add(key);
    const duplicate = !!key && existing.has(key);
    rows.push({
      key: crypto.randomUUID(),
      ...checked,
      duplicate,
      selected: !duplicate && !Object.keys(checked.errors).length,
    });
  }
  if (rows.length > config.maxRows)
    throw new Error(
      `Max ${config.maxRows} records per import. Split the data into smaller batches.`,
    );
  if (!rows.length) throw new Error("No records found. Check your data and column mapping.");
  return { rows, skipped };
}
export function csvTemplate(config: ImportConfig): string {
  const quote = (value: string) =>
    '"' + (/^[=+@-]/.test(value) ? "'" : "") + value.replace(/"/g, '""') + '"';
  return (
    "\uFEFF" +
    [
      config.fields.map((field) => quote(field.label)),
      config.fields.map((field) => quote(field.example ?? field.defaultValue ?? "")),
    ]
      .map((row) => row.join(","))
      .join("\r\n")
  );
}
