import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";
const require = createRequire(import.meta.url);
async function moduleUrl(path, replacements = {}) {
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
}
const colors = await moduleUrl("../src/lib/project-colors.ts"),
  data = await moduleUrl("../src/data.ts", { "./lib/project-colors": colors });
const model = await import(
  await moduleUrl("../src/lib/board-columns.ts", {
    "../data": data,
    "'react'": JSON.stringify(pathToFileURL(require.resolve("react")).href),
      '"react"': JSON.stringify(pathToFileURL(require.resolve("react")).href),
  })
);
const {
  BOARD_CARD_LIMIT,
  BOARD_VIRTUAL_THRESHOLD,
  readColumnPreferences,
  columnStorageKey,
  reconcileColumnOrder,
  orderedColumn,
  placeCard,
  cardOffsets,
  visibleCardRange,
} = model;
const task = (id, status = "To Do") => ({ id, status });
test("columns start collapsed and preferences are isolated by user and project", () => {
  const defaults = readColumnPreferences(null);
  assert.equal(BOARD_CARD_LIMIT, 3);
  assert.ok(Object.values(defaults.expanded).every((value) => value === false));
  assert.notEqual(columnStorageKey("alice", "web"), columnStorageKey("bob", "web"));
  assert.notEqual(columnStorageKey("alice", "web"), columnStorageKey("alice", "game"));
  const saved = readColumnPreferences(
    JSON.stringify({
      expanded: { "To Do": true, Done: "true" },
      order: { "To Do": ["a", "a", null, "b"] },
    }),
  );
  assert.equal(saved.expanded["To Do"], true);
  assert.equal(saved.expanded.Done, false);
  assert.deepEqual(saved.order["To Do"], ["a", "b"]);
  assert.deepEqual(readColumnPreferences("{broken"), defaults);
});
test("filtered counts remain total while a collapsed column shows only three cards", () => {
  const tasks = Array.from({ length: 27 }, (_, index) => task(String(index)));
  const order = reconcileColumnOrder(tasks, tasks, readColumnPreferences(null).order);
  const list = orderedColumn(tasks, "To Do", order);
  assert.equal(list.length, 27);
  assert.equal(list.slice(0, BOARD_CARD_LIMIT).length, 3);
  assert.equal(list.length - BOARD_CARD_LIMIT, 24);
  const filtered = orderedColumn(
    tasks.filter((_, index) => index < 8),
    "To Do",
    order,
  );
  assert.equal(filtered.length - BOARD_CARD_LIMIT, 5);
  assert.deepEqual(
    orderedColumn(tasks.slice(0, 2), "To Do", order).map((row) => row.id),
    ["0", "1"],
  );
});
test("new/imported tasks and completed/reopened tasks lead their columns without reversing a batch", () => {
  const before = [task("old1"), task("old2"), task("done", "Done")];
  const initial = reconcileColumnOrder(before, before, readColumnPreferences(null).order);
  const next = [task("old1", "Done"), task("old2"), task("done"), task("batch1"), task("batch2")];
  const order = reconcileColumnOrder(before, next, initial);
  assert.deepEqual(order["To Do"], ["done", "batch1", "batch2", "old2"]);
  assert.deepEqual(order.Done, ["old1"]);
  assert.deepEqual(
    reconcileColumnOrder(next, next, order),
    order,
    "ordinary edits/realtime refreshes never reorder cards",
  );
});
test("a chosen drop position survives a status change and never duplicates a card", () => {
  const before = [task("a"), task("b"), task("c"), task("move", "Review")];
  const initial = reconcileColumnOrder(before, before, readColumnPreferences(null).order);
  const dropped = placeCard(initial, "move", "To Do", "b", false);
  const after = before.map((row) => (row.id === "move" ? task("move") : row));
  const order = reconcileColumnOrder(before, after, dropped, new Map([["move", "To Do"]]));
  assert.deepEqual(order["To Do"], ["a", "b", "move", "c"]);
  assert.deepEqual(order.Review, []);
  const again = placeCard(order, "move", "To Do", "a", true);
  assert.deepEqual(again["To Do"], ["move", "a", "b", "c"]);
  assert.equal(
    Object.values(again)
      .flat()
      .filter((id) => id === "move").length,
    1,
  );
  assert.equal(
    readColumnPreferences(JSON.stringify({ expanded: {}, order: again })).order["To Do"][0],
    "move",
  );
});
test("variable-height virtualization renders a bounded window and can locate late cards", () => {
  assert.equal(BOARD_VIRTUAL_THRESHOLD, 100);
  const ids = Array.from({ length: 1000 }, (_, index) => String(index)),
    sizes = new Map([
      ["0", 240],
      ["1", 80],
    ]);
  const offsets = cardOffsets(ids, sizes);
  assert.equal(offsets[1], 248);
  assert.equal(offsets[2], 336);
  const range = visibleCardRange(offsets, offsets[700], 600);
  assert.ok(range.start <= 700 && range.end > 700);
  assert.ok(range.end - range.start < 20);
  const end = visibleCardRange(offsets, offsets.at(-1) - 600, 600);
  assert.equal(end.end, 1000);
  assert.deepEqual(visibleCardRange([0], 0, 600), { start: 0, end: 0 });
});
