export type Point = { x: number; y: number };
export type Note = {
  id: string;
  position: Point;
  type: "idea";
  data: {
    tag?: CardTag;
    kind: "note" | "heading" | "image";
    imagePath?: string;
    text: string;
    color: string;
  };
};
export type PlanningFolder = { id: string; name: string; position: Point; cards: string[] };
export type Plan = {
  folders?: PlanningFolder[];
  nodes: Note[];
  edges: { id: string; source: string; target: string }[];
};

export function preferPlanningList(plan: Plan) {
  return plan.nodes.length >= 60 || plan.nodes.filter((n) => n.data.imagePath).length >= 12;
}

export function removeItems(plan: Plan, ids: Set<string>): Plan {
  return {
    ...(plan.folders && {
      folders: plan.folders
        .map((f) => ({ ...f, cards: f.cards.filter((id) => !ids.has(id)) }))
        .filter((f) => f.cards.length),
    }),
    nodes: plan.nodes.filter((n) => !ids.has(n.id)),
    edges: plan.edges.filter((e) => !ids.has(e.id) && !ids.has(e.source) && !ids.has(e.target)),
  };
}

export function connectNotes(plan: Plan, source: string, target: string): Plan {
  if (
    source === target ||
    ![source, target].every((id) => plan.nodes.some((n) => n.id === id)) ||
    plan.edges.some((e) => e.source === source && e.target === target)
  )
    return plan;
  return { ...plan, edges: [...plan.edges, { id: source + ":" + target, source, target }] };
}

export function selectedFolderCards(plan: Plan, selected: Set<string>) {
  return plan.nodes.filter((n) => n.data.kind !== "heading" && selected.has(n.id)).map((n) => n.id);
}

export function nextFolderName(plan: Plan) {
  const used = new Set(plan.folders?.map((f) => f.name.trim().toLowerCase()));
  let number = 1;
  while (used.has("folder " + number)) number++;
  return "Folder " + number;
}

export function saveFolder(plan: Plan, folder: PlanningFolder): Plan {
  const ids = new Set(folder.cards);
  const others = (plan.folders ?? [])
    .filter((f) => f.id !== folder.id)
    .map((f) => ({ ...f, cards: f.cards.filter((id) => !ids.has(id)) }))
    .filter((f) => f.cards.length);
  return { ...plan, folders: folder.cards.length ? [...others, folder] : others };
}

// The grid is a view. Keep each card's original position for ungrouping.
export function folderGrid(cards: Note[], layout: CardLayout) {
  const columns = Math.min(3, Math.max(1, cards.length));
  const offsets = new Map<string, Point>();
  let y = 60;
  for (let i = 0; i < cards.length; i += columns) {
    const row = cards.slice(i, i + columns);
    row.forEach((card, j) => offsets.set(card.id, { x: 20 + j * 264, y }));
    y +=
      Math.max(
        ...row.map(
          (card) => layout.get(card.id)?.measured?.height ?? (card.data.imagePath ? 224 : 92),
        ),
      ) + 24;
  }
  return { offsets, width: columns * 264 + 16, height: y };
}

export function placeNote(plan: Plan, center: Point): Point {
  let x = Math.round(center.x - 120);
  const y = Math.round(center.y - 80);
  while (
    [...plan.nodes, ...(plan.folders ?? [])].some(
      (n) => Math.abs(n.position.x - x) < 264 && Math.abs(n.position.y - y) < 180,
    )
  ) {
    x += 300;
  }
  return { x, y };
}

export function planningImagePath(
  project: string,
  user: string,
  id: string,
  file: Pick<File, "type" | "size">,
) {
  const ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/jpeg"
        ? "jpg"
        : file.type === "image/webp"
          ? "webp"
          : "";
  if (!ext) throw new Error("Choose a PNG, JPG or WebP image.");
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw new Error("Choose a non-empty image up to 5 MB.");
  return [project, user, "planning", id + "." + ext].join("/");
}

// React Flow hides a controlled node until it has dimensions. Keep those
// measurements across moves without writing viewport state to Supabase.
type Size = { width: number; height: number };
export type CardLayout = Map<string, { measured?: Size; position?: Point }>;
type LayoutChange =
  | { type: "dimensions"; id: string; dimensions?: Size }
  | { type: "position"; id: string; position?: Point; dragging?: boolean };

export function updateCardLayout(previous: CardLayout, changes: LayoutChange[]): CardLayout {
  let next = previous;
  for (const change of changes) {
    const current = next.get(change.id);
    const measured = change.type === "dimensions" ? change.dimensions : current?.measured;
    const position =
      change.type === "position"
        ? change.dragging
          ? change.position
          : undefined
        : current?.position;
    if (
      current?.measured?.width === measured?.width &&
      current?.measured?.height === measured?.height &&
      current?.position === position
    )
      continue;
    if (next === previous) next = new Map(previous);
    next.set(change.id, { measured, position });
  }
  return next;
}
export type CardTag = { label: string; shape: "Diamond" | "Circle" | "Square" | "Triangle" };

export function groupPlanningTags(plan: Plan) {
  const groups = new Map<string, { tag: CardTag; nodes: Note[] }>();
  for (const node of plan.nodes) {
    const tag = node.data.tag;
    if (!tag?.label) continue;
    const key = tag.shape + ":" + tag.label.toLowerCase();
    const group = groups.get(key);
    if (group) group.nodes.push(node);
    else groups.set(key, { tag, nodes: [node] });
  }
  return [...groups.values()];
}

export function planningTags(plan: Plan) {
  return groupPlanningTags(plan).map((group) => group.tag);
}

export function editPlanningCard(plan: Plan, id: string, data: Note["data"], share: boolean): Plan {
  const targets = new Set<string>();
  if (share && data.tag) {
    for (const edge of plan.edges) {
      if (edge.source === id) targets.add(edge.target);
      if (edge.target === id) targets.add(edge.source);
    }
  }
  return {
    ...plan,
    nodes: plan.nodes.map((node) => {
      if (node.id === id) return { ...node, data };
      if (targets.has(node.id) && !node.data.tag)
        return { ...node, data: { ...node.data, tag: data.tag } };
      return node;
    }),
  };
}
