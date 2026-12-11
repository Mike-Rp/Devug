import type { FlowGraph, FlowNode } from "./flow-types";
import type { Task } from "../data";
export function layoutGraph(graph: FlowGraph) {
  if (!graph.edges.length)
    return graph.nodes.map((node, index) => ({
      id: node.id,
      position: {
        x: (index % 3) * 330,
        y:
          Math.floor(index / 3) *
          Math.max(160, ...graph.nodes.map((item) => 100 + (item.columns?.length ?? 0) * 22)),
      },
      data: { ...node },
      type: "devug",
    }));
  const ranks = new Map<string, number>(),
    pending = [...graph.nodes],
    incoming = new Set(graph.edges.map((edge) => edge.target));
  let queue = graph.nodes.filter((node) => !incoming.has(node.id)).map((node) => node.id);
  if (!queue.length && pending.length) queue = [pending[0].id];
  queue.forEach((id) => ranks.set(id, 0));
  for (let index = 0; index < queue.length; index++)
    for (const edge of graph.edges.filter((edge) => edge.source === queue[index]))
      if (!ranks.has(edge.target)) {
        ranks.set(edge.target, (ranks.get(edge.source) ?? 0) + 1);
        queue.push(edge.target);
      }
  const heights = new Map<number, number>();
  return graph.nodes.map((node) => {
    const rank = ranks.get(node.id) ?? 0,
      y = heights.get(rank) ?? 0;
    heights.set(rank, y + Math.max(140, 90 + (node.columns?.length ?? 0) * 22));
    return { id: node.id, position: { x: rank * 330, y }, data: { ...node }, type: "devug" };
  });
}
export function linkedFlowTasks(node: FlowNode, tasks: Task[]) {
  const basename = node.file
    ?.split("/")
    .pop()
    ?.replace(/\.[^.]+$/, "");
  const keys = [
    node.label,
    node.label.split(/[/.]/).filter(Boolean).pop(),
    basename && !/^(page|index|layout|route|routes|router|app)$/i.test(basename)
      ? basename
      : undefined,
    node.id.replace(/^(page|table|service):/, ""),
  ].filter((key): key is string => !!key && key.length >= 3);
  return tasks.filter((task) =>
    keys.some((key) =>
      `${task.title}\n${task.description}`.toLowerCase().includes(key.toLowerCase()),
    ),
  );
}
export function safeLiveUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !url.hostname.includes(".") ||
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
        url.hostname,
      ) ||
      /\.(local|internal|localhost)$/.test(url.hostname) ||
      url.hostname.includes(":")
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
