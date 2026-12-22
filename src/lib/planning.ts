export type Point = { x: number; y: number };
export type Note = {
  id: string;
  position: Point;
  type: "idea";
  data: { kind: "note" | "heading"; text: string; color: string };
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
