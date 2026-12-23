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
export type Plan = {
  nodes: Note[];
  edges: { id: string; source: string; target: string }[];
};

export function removeItems(plan: Plan, ids: Set<string>): Plan {
  return {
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

export function placeNote(plan: Plan, center: Point): Point {
  let x = Math.round(center.x - 120);
  const y = Math.round(center.y - 80);
  while (
    plan.nodes.some((n) => Math.abs(n.position.x - x) < 264 && Math.abs(n.position.y - y) < 180)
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
  if (!ext) throw new Error("Paste a PNG, JPG or WebP image.");
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw new Error("Paste a non-empty image up to 5 MB.");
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
