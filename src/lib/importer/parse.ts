import type { ImportConfig, ImportValues, SourceData } from "./types";
export const keyOf = (value: string): string =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function delimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (quoted || !cell) quoted = !quoted;
      else throw new Error("Invalid quoted value.");
    } else if (!quoted && (char === delimiter || char === "\n")) {
      row.push(cell);
      cell = "";
      if (char === "\n") {
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
      }
    } else cell += char;
  }
  if (quoted) throw new Error("A quoted value is missing its closing quote.");
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}
export function tabular(matrix: unknown[][], format: string): SourceData {
  const meaningful = matrix.filter((row) => row.some((cell) => String(cell ?? "").trim())),
    [first, ...rest] = meaningful;
  if (!first) throw new Error("No records found.");
  if (first.length > 50) throw new Error("Max 50 source columns.");
  const headers = first.map((cell, index) => String(cell ?? "").trim() || `Column ${index + 1}`);
  if (new Set(headers.map(keyOf)).size !== headers.length)
    throw new Error("Source column headers must be unique.");
  const rows = rest.map((row) =>
    Object.fromEntries(
      headers.map((header, index) => [
        header,
        row[index] instanceof Date
          ? (row[index] as Date).toISOString().slice(0, 10)
          : String(row[index] ?? ""),
      ]),
    ),
  );
  return { headers, rows, hasHeaders: true, format };
}
export function parseSource(
  input: string,
  config: Pick<ImportConfig, "list" | "fields">,
  extension = "",
): SourceData {
  if (new TextEncoder().encode(input).length > 2097152) throw new Error("Max 2 MB per import.");
  const text = input
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!text) throw new Error("Paste a list or choose a file.");
  const fenced = text.match(/```(?:json)?\s*\n(\s*\[[\s\S]*?\])\s*\n```/i)?.[1],
    arrayStart = text.search(/^\s*\[\s*\{/m),
    json =
      fenced ??
      (text.startsWith("[") && !/^\[[ xX]\]/.test(text)
        ? text
        : arrayStart >= 0
          ? text.slice(arrayStart, text.lastIndexOf("]") + 1)
          : null);
  if (json || extension === "json") {
    let values: unknown;
    try {
      values = JSON.parse(json ?? text);
    } catch {
      throw new Error("Use a JSON array of record objects.");
    }
    if (
      !Array.isArray(values) ||
      !values.every((row) => row && typeof row === "object" && !Array.isArray(row))
    )
      throw new Error("Use a JSON array of record objects.");
    const headers = [...new Set(values.flatMap((row) => Object.keys(row)))];
    if (headers.length > 50) throw new Error("Max 50 source columns.");
    return {
      headers,
      rows: values.map((row) =>
        Object.fromEntries(
          headers.map((header) => {
            const value = row[header];
            return [
              header,
              Array.isArray(value)
                ? value.join(", ")
                : value && typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value ?? ""),
            ];
          }),
        ),
      ),
      hasHeaders: true,
      format: "JSON",
    };
  }
  const lines = text.split("\n"),
    table = lines.findIndex(
      (line, index) => line.includes("|") && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1] ?? ""),
    );
  if (table >= 0) {
    const cells = (line: string) =>
      line
        .trim()
        .replace(/^\||\|$/g, "")
        .split(/(?<!\\)\|/)
        .map((value) => value.trim().replace(/\\\|/g, "|"));
    const matrix = [cells(lines[table])];
    for (let i = table + 2; i < lines.length && lines[i].includes("|") && lines[i].trim(); i++)
      matrix.push(cells(lines[i]));
    return tabular(matrix, "Markdown table");
  }
  const delimiter = extension === "tsv" || lines[0].includes("\t") ? "\t" : ",";
  if (
    ["csv", "tsv"].includes(extension) ||
    (lines[0].includes(delimiter) && !/^\s*(?:[-*+]\s|\d+[.)]\s)/.test(lines[0]))
  ) {
    const matrix = delimitedRows(text, delimiter),
      headers = matrix[0] ?? [];
    const known = headers.some((value) =>
      config.fields.some((field) =>
        [field.key, field.label, ...(field.aliases ?? [])].some(
          (alias) => keyOf(alias) === keyOf(value),
        ),
      ),
    );
    if (
      ["csv", "tsv"].includes(extension) ||
      delimiter === "\t" ||
      known ||
      (matrix.length > 1 &&
        headers.length > 1 &&
        matrix.every((row) => row.length === headers.length))
    )
      return tabular(matrix, delimiter === "\t" ? "TSV" : "CSV");
  }
  const rows: ImportValues[] = [],
    hasBullets = lines.some((line) => /^\s*(?:[-*+]\s+|\d+[.)]\s+|\[[ xX]\]\s+)/.test(line));
  let group = "",
    last: ImportValues | undefined,
    indent = 0,
    hasGroup = false;
  const { title, detail, groupField, checkbox } = config.list;
  for (const line of lines) {
    if (!line.trim()) continue;
    const heading = line.match(/^\s*(?:#{1,6}\s+(.+?)\s*#*|\*\*(.+?)\*\*)\s*$/);
    if (heading) {
      group = heading[1] ?? heading[2];
      last = undefined;
      hasGroup = true;
      continue;
    }
    const depth = line.match(/^\s*/)?.[0].replace(/\t/g, "    ").length ?? 0;
    if (last && depth > indent && detail) {
      last[detail] += (last[detail] ? "\n" : "") + line.trim();
      continue;
    }
    if (hasBullets && !/^\s*(?:[-*+]\s+|\d+[.)]\s+|\[[ xX]\]\s+)/.test(line)) continue;
    const raw = line.trim().replace(/^(?:[-*+]\s+|\d+[.)]\s+)/, ""),
      checked = raw.match(/^\[([ xX])\]\s*/),
      label = raw.replace(/^\[[ xX]\]\s*/, "").trim();
    if (!label || /^```/.test(label)) continue;
    last = { [title]: label, ...(detail ? { [detail]: "" } : {}), Group: group };
    if (groupField) {
      const field = config.fields.find((field) => field.key === groupField),
        match = field?.options?.find((option) =>
          [option.value, option.label, ...(option.aliases ?? [])].some(
            (alias) => keyOf(alias) === keyOf(group),
          ),
        );
      if (match) last[groupField] = match.value;
    }
    if (checkbox && checked)
      last[checkbox.field] = checked[1].toLowerCase() === "x" ? checkbox.on : checkbox.off;
    rows.push(last);
    indent = depth;
  }
  return {
    headers: [
      title,
      ...(detail ? [detail] : []),
      ...(hasGroup ? ["Group"] : []),
      ...(groupField ? [groupField] : []),
    ],
    rows,
    hasHeaders: hasGroup,
    format: "Plain list",
  };
}
