export type Point = { x: number; y: number };
export type Note = {
  id: string;
  position: Point;
  type: "idea";
  data: { kind: "note" | "heading" | "image"; imagePath?: string; text: string; color: string };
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
