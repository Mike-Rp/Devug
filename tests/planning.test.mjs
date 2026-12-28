import { canOpenPlanning } from "../src/lib/project-types.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  connectNotes,
  removeItems,
  placeNote,
  saveFolder,
  folderGrid,
  preferPlanningList,
  selectedFolderCards,
  nextFolderName,
} from "../src/lib/planning.ts";
test("quick grouping uses selected notes and images only and skips existing folder names", () => {
  const board = {
    nodes: ["image", "heading", "note", "note"].map((kind, i) => ({
      id: String(i),
      data: { kind },
    })),
    edges: [],
    folders: [{ name: "Folder 1" }, { name: "folder 2" }],
  };
  assert.deepEqual(selectedFolderCards(board, new Set(["0", "1", "2", "edge"])), ["0", "2"]);
  assert.deepEqual(selectedFolderCards(board, new Set(["0", "1"])), ["0"]);
  assert.equal(nextFolderName(board), "Folder 3");
  assert.equal(nextFolderName(plan), "Folder 1");
});
test("moving, removing and ungrouping folder cards preserves positions and connections", () => {
  const original = connectNotes(plan, "a", "b");
  const first = { id: "f", name: "Ideas", cards: ["a", "b"], position: { x: 0, y: 0 } };
  const grouped = saveFolder(original, first);
  const moved = saveFolder(grouped, { ...first, id: "g", cards: ["b", "c"] });
  assert.deepEqual(
    moved.folders.map((f) => f.cards),
    [["a"], ["b", "c"]],
  );
  assert.deepEqual(
    removeItems(moved, new Set(["a"])).folders.map((f) => f.id),
    ["g"],
  );
  const freed = saveFolder(grouped, { ...first, cards: [] });
  assert.deepEqual(freed.folders, []);
  assert.equal(freed.nodes, original.nodes);
  assert.equal(freed.edges, original.edges);
});
test("folder grid leaves space for the tallest note before the next row", () => {
  const cards = ["a", "b", "c", "d"].map((id) => ({ id, data: { kind: "note" } }));
  const grid = folderGrid(cards, new Map([["b", { measured: { width: 240, height: 358 } }]]));
  assert.equal(grid.offsets.get("d").y, 60 + 358 + 24);
  assert.ok(grid.height > grid.offsets.get("d").y);
});
import { readAppRoute, safeReturnPath } from "../src/lib/app-route.ts";
import { loadTs } from "./helpers/load-ts.mjs";

const { projectNavigation } = await loadTs("src/navigation.ts", {
  "./lib/project-types": new URL("../src/lib/project-types.ts", import.meta.url).href,
});

test("an owner can open a missing canvas without enabling it for unrelated members", () => {
  const routes = (project, owner) =>
    projectNavigation("game", canOpenPlanning(project, owner)).map((n) => n.route);
  const project = { id: "new-game" };
  assert.ok(routes(project, true).includes("planning"));
  assert.ok(!routes(undefined, true).includes("planning"));
  assert.ok(!routes(project, false).includes("planning"));
  assert.ok(routes({ ...project, planning: { nodes: [], edges: [] } }, false).includes("planning"));
  assert.equal(project.planning, undefined);
});

test("Planning is independent of Flow", () => {
  for (const type of ["game", "website", "app", "web-system", undefined]) {
    assert.ok(!projectNavigation(type).some((n) => n.route === "planning"));
    const routes = projectNavigation(type, true).map((n) => n.route);
    assert.ok(routes.includes("planning"));
    assert.equal(routes.includes("flow"), type === "web-system");
  }
  assert.equal(readAppRoute({ pathname: "/planning", hash: "" }).route, "planning");
  assert.equal(safeReturnPath("/planning"), "/planning");
});

test("mobile Planning defaults to a light list for image-heavy or large canvases", () => {
  const board = (count, images) => ({
    nodes: Array.from({ length: count }, (_, i) => ({
      data: i < images ? { imagePath: "image" + i } : { kind: "note" },
    })),
  });
  assert.equal(preferPlanningList(board(11, 11)), false);
  assert.equal(preferPlanningList(board(20, 12)), true);
  assert.equal(preferPlanningList(board(60, 0)), true);
  assert.equal(preferPlanningList(board(0, 0)), false);
});
const plan = {
  nodes: ["a", "b", "c"].map((id, i) => ({ id, position: { x: i * 300, y: 0 } })),
  edges: [],
};

test("connections reject loops, missing notes and duplicates", () => {
  const linked = connectNotes(plan, "a", "b");
  assert.equal(linked.edges.length, 1);
  assert.equal(connectNotes(linked, "a", "b"), linked);
  assert.equal(connectNotes(linked, "a", "a"), linked);
  assert.equal(connectNotes(linked, "a", "missing"), linked);
  assert.equal(plan.edges.length, 0);
});

test("deleting a note removes its arrows and preserves unrelated connections and undo history", () => {
  const linked = connectNotes(connectNotes(connectNotes(plan, "a", "b"), "b", "c"), "a", "c");
  const next = removeItems(linked, new Set(["b"]));
  assert.deepEqual(
    next.nodes.map((n) => n.id),
    ["a", "c"],
  );
  assert.deepEqual(
    next.edges.map((e) => e.id),
    ["a:c"],
  );
  assert.equal(linked.edges.length, 3);
  assert.deepEqual(removeItems(next, new Set(["a:c"])).nodes, next.nodes);
});

test("new notes are offset from a card already in the center", () => {
  assert.deepEqual(placeNote(plan, { x: 120, y: 80 }), { x: 900, y: 0 });
});

import { securityDatabase, member } from "./helpers/security-db.mjs";
test("project plans survive reload and are read-only for members", async () => {
  const f = await securityDatabase();
  try {
    const [alpha, beta] = f.projects;
    const planning = {
      nodes: [
        {
          id: "a",
          type: "idea",
          position: { x: 45, y: 60 },
          data: { kind: "note", color: "#58adff", text: "First idea" },
        },
      ],
      edges: [],
    };
    const save = (before, after) =>
      f.rpc("apply_devug_changes", [
        JSON.stringify([{ collection: "projects", id: before.id, before, after }]),
      ]);
    planning.folders = [
      { id: "folder", name: "References", cards: ["a"], position: { x: 45, y: 60 } },
    ];
    const updated = { ...alpha, planning };
    await save(alpha, updated);
    const saved = (await f.load()).projects;
    assert.deepEqual(saved.find((p) => p.id === alpha.id).planning, planning);
    assert.equal(saved.find((p) => p.id === beta.id).planning, undefined);
    await f.actor(member);
    assert.deepEqual((await f.load()).projects[0].planning, planning);
    await assert.rejects(save(updated, alpha), /owner|Mike-Rp/i);
  } finally {
    await f.db.close();
  }
});

import { planningImagePath } from "../src/lib/planning.ts";
import { owner } from "./helpers/security-db.mjs";

test("Planning accepts supported clipboard images up to 5 MB only", () => {
  for (const [type, ext] of [
    ["image/png", "png"],
    ["image/jpeg", "jpg"],
    ["image/webp", "webp"],
  ]) {
    assert.equal(
      planningImagePath("alpha", owner, "sample", { type, size: 5242880 }),
      "alpha/" + owner + "/planning/sample." + ext,
    );
  }
  assert.throws(
    () => planningImagePath("alpha", owner, "sample", { type: "image/svg+xml", size: 120 }),
    /PNG/,
  );
  assert.throws(
    () => planningImagePath("alpha", owner, "sample", { type: "image/png", size: 5242881 }),
    /5 MB/,
  );
});

test("Planning images are readable only in projects the viewer belongs to", async () => {
  const f = await securityDatabase();
  try {
    for (const project of ["alpha", "beta"]) {
      const path = planningImagePath(project, owner, "sample", { type: "image/png", size: 120 });
      await f.db.query(
        "insert into storage.objects(bucket_id,name,owner,owner_id,metadata) values('devug-bug-screenshots',$1,$2::uuid,$2::text,$3)",
        [path, owner, JSON.stringify({ size: 120, mimetype: "image/png" })],
      );
    }
    await f.actor(member);
    const result = await f.db.query(
      "select name from storage.objects where bucket_id='devug-bug-screenshots'",
    );
    assert.deepEqual(
      result.rows.map((r) => r.name),
      ["alpha/" + owner + "/planning/sample.png"],
    );
  } finally {
    await f.db.close();
  }
});

import { updateCardLayout } from "../src/lib/planning.ts";
test("drag frames preserve measured sizes of the moving card and its connected neighbor", () => {
  const dimensions = { width: 240, height: 80 };
  const measured = updateCardLayout(new Map(), [
    { type: "dimensions", id: "note", dimensions },
    { type: "dimensions", id: "image", dimensions: { width: 240, height: 208 } },
  ]);
  const move = { type: "position", id: "note", dragging: true, position: { x: 60, y: 40 } };
  const dragging = updateCardLayout(measured, [move]);
  assert.deepEqual(dragging.get("note").measured, dimensions);
  assert.equal(dragging.get("image"), measured.get("image"));
  assert.equal(measured.get("note").position, undefined);
  const resized = updateCardLayout(dragging, [
    { type: "dimensions", id: "note", dimensions: { width: 240, height: 105 } },
  ]);
  assert.deepEqual(resized.get("note").position, move.position);
  const released = updateCardLayout(resized, [{ ...move, dragging: false }]);
  assert.equal(released.get("note").position, undefined);
  assert.equal(released.get("note").measured.height, 105);
  assert.equal(
    updateCardLayout(released, [
      { type: "dimensions", id: "note", dimensions: { width: 240, height: 105 } },
    ]),
    released,
  );
});

import { editPlanningCard, planningTags } from "../src/lib/planning.ts";
test("tags can be reused and shared in both directions without overwriting another tag", () => {
  const tag = { label: "KINGDOM EXPANSION EFFECT", shape: "Diamond" };
  const existing = { label: "Terrain", shape: "Circle" };
  const original = {
    nodes: ["a", "b", "c", "d", "e"].map((id) => ({
      id,
      data: {
        kind: id === "b" ? "image" : "note",
        text: id,
        tag: id === "c" ? existing : undefined,
      },
    })),
    edges: [
      { source: "b", target: "a" },
      { source: "a", target: "c" },
      { source: "a", target: "d" },
      { source: "d", target: "e" },
    ],
  };
  const data = { ...original.nodes[0].data, tag };
  const single = editPlanningCard(original, "a", data, false);
  assert.equal(single.nodes[1].data.tag, undefined);
  const shared = editPlanningCard(original, "a", data, true);
  assert.deepEqual(
    shared.nodes.map((n) => n.data.tag),
    [tag, tag, existing, tag, undefined],
  );
  assert.deepEqual(planningTags(shared), [tag, existing]);
  assert.equal(shared.nodes[1].data.text, "b");
  assert.equal(shared.edges, original.edges);
  const removed = editPlanningCard(shared, "a", original.nodes[0].data, true);
  assert.equal(removed.nodes[0].data.tag, undefined);
  assert.equal(removed.nodes[1].data.tag, tag);
});

import { groupPlanningTags } from "../src/lib/planning.ts";
test("tag navigation groups matching labels by shape and skips untagged cards", () => {
  const card = (id, label, shape = "Diamond") => ({
    id,
    data: { tag: label ? { label, shape } : undefined },
  });
  const nodes = [
    card("note", "Expansion"),
    card("other", "Expansion", "Circle"),
    card("image", "EXPANSION"),
    card("empty"),
  ];
  assert.deepEqual(
    groupPlanningTags({ nodes, edges: [] }).map((g) => g.nodes.map((n) => n.id)),
    [["note", "image"], ["other"]],
  );
});
