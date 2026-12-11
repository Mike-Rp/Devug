import { useEffect, useId, useMemo, useState } from "react";
import { Background, Controls, MiniMap, ReactFlow, type NodeProps, type Node } from "@xyflow/react";
import mermaid from "mermaid";
import DOMPurify from "dompurify";
import type { FlowNode } from "../lib/flow-types";
import "@xyflow/react/dist/style.css";
import "./flow.css";
let rendering = Promise.resolve();
mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  htmlLabels: false,
  maxTextSize: 50000,
  maxEdges: 500,
  suppressErrorRendering: true,
  theme: "dark",
  fontFamily: "Inter, sans-serif",
  flowchart: { useMaxWidth: false },
});
type MermaidNode = Node<{
  svg: string;
  width: number;
  height: number;
  file: string;
  select: (node: FlowNode) => void;
}>;
function SvgDiagram({ data }: NodeProps<MermaidNode>) {
  const select = (target: EventTarget) => {
    const element = (target as Element).closest("g.node");
    if (!element) return;
    const id =
      element.getAttribute("data-id") ?? element.id.replace(/^flowchart-/, "").replace(/-\d+$/, "");
    data.select({
      id,
      label:
        element.querySelector(".label")?.textContent?.trim() || element.textContent?.trim() || id,
      kind: "flow",
      file: data.file,
    });
  };
  return (
    <div
      className="devug-mermaid"
      style={{ width: data.width, height: data.height }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          select(event.target);
        }
      }}
      onClick={(event) => {
        event.stopPropagation();
        select(event.target);
      }}
      dangerouslySetInnerHTML={{ __html: data.svg }}
    />
  );
}
const nodeTypes = { mermaid: SvgDiagram };
export default function MermaidCanvas({
  source,
  file,
  onSelect,
}: {
  source: string;
  file: string;
  onSelect: (node: FlowNode) => void;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ""),
    [result, setResult] = useState<{ svg: string; width: number; height: number } | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    setResult(null);
    const clean = source
      .replace(/^\s*---[\s\S]*?---\s*/, "")
      .replace(/%%\s*\{[\s\S]*?\}\s*%%/g, "")
      .replace(/^\s*(?:classDef|style|click|linkStyle)\b.*$/gm, "");
    rendering = rendering.then(async () => {
      try {
        if (/@\{[^}]*\b(?:img|icon)\s*:/i.test(clean))
          throw new Error("External image nodes are not supported.");
        const { svg } = await mermaid.render(`devugFlow${id}`, clean);
        const safe = DOMPurify.sanitize(svg, {
          USE_PROFILES: { svg: true, svgFilters: true },
          FORBID_TAGS: ["foreignObject", "script", "a", "image", "iframe", "use", "style"],
          FORBID_ATTR: ["href", "xlink:href", "style"],
        });
        const parsed = new DOMParser().parseFromString(safe, "image/svg+xml").documentElement,
          box = parsed.getAttribute("viewBox")?.split(/[ ,]+/).map(Number);
        const width = Math.max(200, Math.min(12000, box?.[2] || 800)),
          height = Math.max(150, Math.min(12000, box?.[3] || 500));
        parsed.querySelectorAll("g.node").forEach((node) => {
          node.setAttribute("tabindex", "0");
          node.setAttribute("role", "button");
          node.setAttribute("aria-label", node.textContent?.trim() || "Flow node");
        });
        if (active) setResult({ svg: parsed.outerHTML, width, height });
      } catch {
        if (active)
          setError("This Mermaid source could not be rendered. Check its syntax and try again.");
      }
    });
    return () => {
      active = false;
    };
  }, [source, id]);
  const nodes = useMemo<MermaidNode[]>(
    () =>
      result
        ? [
            {
              id: "mermaid",
              type: "mermaid",
              position: { x: 0, y: 0 },
              data: { ...result, file, select: onSelect },
              draggable: false,
              width: result.width,
              height: result.height,
            },
          ]
        : [],
    [result, file, onSelect],
  );
  if (error)
    return (
      <p
        role="alert"
        className="rounded-xl border border-danger/20 bg-danger/5 p-5 text-sm text-danger"
      >
        {error}
      </p>
    );
  if (!result) return <p className="p-8 text-sm text-label2">Rendering flow…</p>;
  return (
    <div className="devug-flow h-[min(68vh,740px)] min-h-[360px] overflow-hidden rounded-[18px] border border-white/10 bg-[#09090B]">
      <ReactFlow
        key={source}
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        fitView
        nodesDraggable={false}
        panOnDrag
        zoomOnScroll={false}
        zoomActivationKeyCode={["Control", "Meta"]}
        minZoom={0.1}
        maxZoom={3}
        className="dark"
      >
        <Background color="rgba(235,235,245,.12)" gap={20} />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable bgColor="#141416" nodeColor="#343438" />
      </ReactFlow>
    </div>
  );
}
