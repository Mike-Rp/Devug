import { useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useNodesState,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { Database, FileCode2, Layers } from "lucide-react";
import { layoutGraph } from "../lib/flow-utils";
import type { FlowGraph, FlowNode } from "../lib/flow-types";
import "@xyflow/react/dist/style.css";
import "./flow.css";
type CanvasNode = Node<FlowNode & Record<string, unknown>>;
function DiagramNode({ data, selected }: NodeProps<CanvasNode>) {
  const Icon = data.kind === "table" ? Database : data.kind === "service" ? Layers : FileCode2;
  const [updated, setUpdated] = useState(false);
  useEffect(() => {
    const remaining = data.updated_at ? Date.parse(data.updated_at) + 86400000 - Date.now() : 0;
    setUpdated(remaining > 0);
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setUpdated(false), remaining);
    return () => clearTimeout(timer);
  }, [data.updated_at]);
  return (
    <div
      className={`w-60 overflow-hidden rounded-[14px] border bg-[#1C1C1E] shadow-lg ${selected ? "border-accent" : "border-white/10"}`}
    >
      <Handle type="target" position={Position.Left} />
      <div className="flex items-center gap-2.5 px-4 py-3">
        <Icon className="h-4 w-4 shrink-0 text-label2" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{data.label}</span>
        {updated && (
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-accent"
            aria-label="Updated in the latest push"
            title={data.commit_message ?? "Updated"}
          />
        )}
      </div>
      {data.columns?.length ? (
        <ul className="border-t border-white/8 px-4 py-2">
          {data.columns.map((column, index) => (
            <li
              key={`${column}-${index}`}
              className="py-1 font-mono text-[10px] leading-snug text-label2"
            >
              {column}
            </li>
          ))}
        </ul>
      ) : (
        data.file && (
          <p className="truncate border-t border-white/8 px-4 py-2 font-mono text-[10px] text-label3">
            {data.file}
          </p>
        )
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const nodeTypes = { devug: DiagramNode };
export default function FlowCanvas({
  graph,
  onSelect,
}: {
  graph: FlowGraph;
  onSelect: (node: FlowNode) => void;
}) {
  const initial = useMemo(() => layoutGraph(graph), [graph]),
    [nodes, setNodes, onNodesChange] = useNodesState<CanvasNode>(initial);
  useEffect(() => setNodes(initial), [initial, setNodes]);
  const edges = useMemo(
    () =>
      graph.edges.map((edge) => ({
        ...edge,
        type: "smoothstep",
        style: { stroke: "rgba(235,235,245,.35)", strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: "rgba(235,235,245,.45)" },
        labelStyle: { fill: "rgba(235,235,245,.6)", fontSize: 10 },
        labelBgStyle: { fill: "#141416" },
      })),
    [graph.edges],
  );
  return (
    <div className="devug-flow h-[min(68vh,740px)] min-h-[360px] overflow-hidden rounded-[18px] border border-white/10 bg-[#09090B]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => onSelect(node.data)}
        fitView
        minZoom={0.15}
        maxZoom={2.5}
        zoomOnScroll={false}
        zoomActivationKeyCode={["Control", "Meta"]}
        panOnDrag
        className="dark"
      >
        <Background color="rgba(235,235,245,.12)" gap={20} size={1} />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor="#343438"
          nodeStrokeColor="#56565C"
          bgColor="#141416"
          maskColor="rgba(0,0,0,.45)"
        />
      </ReactFlow>
    </div>
  );
}
