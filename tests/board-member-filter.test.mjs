import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const source = await readFile(
  new URL("../src/lib/board-member-filter.ts", import.meta.url),
  "utf8",
);
const { toggleBoardMember, selectBoardQuickView, isMyTasksFilter, countMyBoardTasks } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(
        ts.transpileModule(source, {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
        }).outputText,
      ).toString("base64")
  );
test("my avatar and My tasks tab share one active state and either can clear it", () => {
  const start = { view: "All", people: [] };
  const clicked = toggleBoardMember(start, "me", "me");
  assert.deepEqual(clicked, { view: "My tasks", people: [] });
  assert.equal(isMyTasksFilter(clicked, "me"), true);
  assert.deepEqual(toggleBoardMember(clicked, "me", "me"), start);
  assert.deepEqual(selectBoardQuickView(start, "My tasks"), clicked);
  assert.deepEqual(selectBoardQuickView(clicked, "All"), start);
});
test("switching between my tasks and other members cannot leave conflicting filters", () => {
  const mine = toggleBoardMember({ view: "All", people: ["alice", "bob"] }, "me", "me");
  assert.deepEqual(mine, { view: "My tasks", people: [] });
  assert.deepEqual(toggleBoardMember(mine, "alice", "me"), { view: "All", people: ["alice"] });
  assert.deepEqual(selectBoardQuickView({ view: "All", people: ["alice"] }, "My tasks"), mine);
  assert.deepEqual(toggleBoardMember({ view: "Today", people: [] }, "alice", "me"), {
    view: "Today",
    people: ["alice"],
  });
  assert.deepEqual(toggleBoardMember({ view: "All", people: ["alice", "bob"] }, "alice", "me"), {
    view: "All",
    people: ["bob"],
  });
});
test("My tasks badge counts the same searchable type-filtered set that selecting the tab displays", () => {
  const tasks = [
    { id: "A-1", title: "Login screen", type: "Feature", assignee: "me" },
    { id: "A-2", title: "Login issue", type: "Bug", assignee: "me" },
    { id: "A-3", title: "Login screen", type: "Feature", assignee: "alice" },
    { id: "A-4", title: "Unassigned", type: "Bug" },
  ];
  assert.equal(countMyBoardTasks(tasks, "me", "", []), 2);
  assert.equal(countMyBoardTasks(tasks, "me", " LOGIN ", ["Bug"]), 1);
  assert.equal(countMyBoardTasks(tasks, "me", "A-1", []), 1);
  assert.equal(countMyBoardTasks(tasks, "me", "missing", []), 0);
  const next = selectBoardQuickView({ view: "All", people: ["alice"] }, "My tasks");
  assert.equal(next.people.length, 0);
  assert.equal(
    tasks.filter((task) => task.assignee === "me").length,
    countMyBoardTasks(tasks, "me", "", []),
  );
});
