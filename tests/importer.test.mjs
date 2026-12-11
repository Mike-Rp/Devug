import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const url = async (path, replacements = {}) => {
  let source = await readFile(new URL(path, import.meta.url), "utf8");
  for (const [from, to] of Object.entries(replacements)) source = source.replaceAll(from, to);
  return (
    "data:text/javascript;base64," +
    Buffer.from(
      ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText,
    ).toString("base64")
  );
};
const colors = await url("../src/lib/project-colors.ts"),
  data = await url("../src/data.ts", { "./lib/project-colors": colors }),
  schema = await url("../src/lib/task-schema.ts", { "../data": data }),
  { TASK_FIELDS } = await import(schema);
const parse = await url("../src/lib/importer/parse.ts"),
  { parseSource, tabular } = await import(parse),
  { makeDrafts, autoMapping, normalizeDate, csvTemplate } = await import(
    await url("../src/lib/importer/normalize.ts", { "./parse": parse })
  ),
  { checkWorkbook } = await import(await url("../src/lib/importer/files.ts", { "./parse": parse }));
const config = {
  entity: "task",
  fields: TASK_FIELDS.map((field) =>
    field.key === "assignee"
      ? {
          ...field,
          options: [
            { value: "lia", label: "Lia Santos", aliases: ["lia@example.com", "liacodes"] },
          ],
        }
      : field,
  ),
  list: {
    title: "title",
    detail: "description",
    groupField: "status",
    checkbox: { field: "status", on: "Done", off: "To Do" },
  },
  duplicateKey: ["title"],
  maxRows: 100,
  existing: [{ title: "Existing task" }],
};
const preview = (text, extension = "") => {
  const source = parseSource(text, config, extension);
  return makeDrafts(source, autoMapping(source, config), config);
};
test("plain lists preserve order, groups, checkbox precedence, indented remarks and skip prose outside bullets", () => {
  const source = parseSource(
    "Some introduction\n## In Progress\n- Build login\n  Validate inputs\n- [x] Set up repo\n## Backend\n- [ ] Add database\nThanks!",
    config,
  );
  assert.equal(source.rows.length, 3);
  assert.equal(source.rows[0].status, "In Progress");
  assert.equal(source.rows[0].description, "Validate inputs");
  assert.equal(source.rows[1].status, "Done");
  assert.equal(source.rows[2].status, "To Do");
  assert.equal(source.rows[2].Group, "Backend");
  assert.equal(source.hasHeaders, true);
});
test("CSV, TSV, Markdown tables and JSON map existing fields and normalize without rendering HTML", () => {
  const csv = preview(
    '\uFEFFTitle,notes,state,priority,assigned to,due date\n"Build login","Line one\nLine two",wip,hi,lia@example.com,12/31/2026',
    "csv",
  ).rows[0];
  assert.equal(csv.values.description, "Line one\nLine two");
  assert.equal(csv.values.status, "In Progress");
  assert.equal(csv.values.priority, "High");
  assert.equal(csv.values.assignee, "lia");
  assert.equal(csv.values.due, "2026-12-31");
  assert.deepEqual(csv.errors, {});
  assert.equal(preview("Title\tPriority\nBuild API\tlow", "tsv").rows[0].values.priority, "Low");
  assert.equal(
    preview(
      "Ignore me\n| Title | Notes |\n| --- | --- |\n| Add login | <script>alert(1)</script> |\n\nIgnore me too",
    ).rows[0].values.description,
    "<script>alert(1)</script>",
  );
  assert.equal(
    preview('```json\n[{"title":"Build API","priority":"hi"}]\n```').rows[0].values.priority,
    "High",
  );
});
test("invalid enums and relations remain visible, required errors and existing duplicates are deselected", () => {
  const rows = preview(
    "title,assignee,status\nNew task,nobody,custom\nExisting task,,\n,,\nAB,,",
    "csv",
  ).rows;
  assert.equal(rows[0].values.assignee, "nobody");
  assert.match(rows[0].errors.assignee, /Unmatched/);
  assert.match(rows[0].errors.status, /Unmatched/);
  assert.equal(rows[0].selected, false);
  assert.equal(rows[1].duplicate, true);
  assert.equal(rows[1].selected, false);
  assert.equal(rows[2].selected, false);
  const unique = preview("- Build API\n- build API\n- Next task");
  assert.equal(unique.rows.length, 2);
  assert.equal(unique.skipped, 1);
  assert.throws(
    () => preview(Array.from({ length: 101 }, (_, i) => `Task ${i}`).join("\n")),
    /Max 100/,
  );
});
test("date normalization rejects impossible dates and template roundtrips with the same schema", () => {
  assert.equal(normalizeDate("2026-02-30"), null);
  assert.equal(normalizeDate("2028/2/29"), "2028-02-29");
  assert.equal(normalizeDate("Dec 31, 2026"), "2026-12-31");
  assert.equal(normalizeDate("31 Dec 2026"), "2026-12-31");
  assert.equal(preview(csvTemplate(config), "csv").rows[0].values.title, "Build login page");
  assert.throws(
    () =>
      parseSource("x,y\n1,2", config, "csv") &&
      tabular(
        [
          ["Title", "TITLE"],
          ["One", "Two"],
        ],
        "CSV",
      ),
    /unique/,
  );
  assert.throws(() => parseSource('title\n"unfinished', config, "csv"), /closing quote/);
});
test("ZIP preflight rejects invalid and oversized XLSX directories before decompression", () => {
  assert.throws(() => checkWorkbook(new ArrayBuffer(25)), /valid .xlsx/);
  const bytes = new ArrayBuffer(68),
    view = new DataView(bytes);
  view.setUint32(0, 0x02014b50, true);
  view.setUint32(24, 30000000, true);
  view.setUint32(46, 0x06054b50, true);
  view.setUint16(56, 1, true);
  view.setUint32(62, 0, true);
  assert.throws(() => checkWorkbook(bytes), /Expanded workbook/);
});
test("the same importer supports a different schema and group mappings without task field names", () => {
  const other = {
    fields: [
      { key: "subject", label: "Subject", type: "text", required: true },
      { key: "context", label: "Context", type: "longtext" },
      { key: "quantity", label: "Quantity", type: "number" },
      { key: "active", label: "Active", type: "boolean" },
      { key: "labels", label: "Labels", type: "tags" },
    ],
    list: { title: "subject", detail: "context" },
    duplicateKey: ["subject"],
    maxRows: 100,
    existing: [],
    labelField: "labels",
  };
  const source = parseSource("Intro\n**Backend**\n- Set up server\n  Context text", other),
    mapping = autoMapping(source, other);
  mapping.Group = "__label";
  const rows = makeDrafts(source, mapping, other).rows;
  assert.equal(rows[0].values.subject, "Set up server");
  assert.equal(rows[0].values.context, "Context text");
  assert.equal(rows[0].values.labels, "Backend");
  const table = parseSource("Arbitrary,Value\nExample,12", other);
  assert.equal(table.hasHeaders, true);
  assert.equal(normalizeDate("Feb 30, 2026"), null);
});
