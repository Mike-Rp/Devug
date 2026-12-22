import { createContext, useContext, useRef, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeProps,
} from "@xyflow/react";
import { Check, GripHorizontal, StickyNote, Trash2, Type, Undo2 } from "lucide-react";
import { canOpenPlanning } from "../lib/project-types";
import { useStore } from "../store";
import { PlanningImage, usePlanningPaste } from "../components/PlanningImage";
import { Button, IconButton, Shortcut } from "../ui";
import {
  connectNotes,
  placeNote,
  removeItems,
  type Note,
  type Plan,
  type Point,
} from "../lib/planning";
import "@xyflow/react/dist/style.css";
import "../components/flow.css";

const palette = {
  Blue: "#58adff",
  Violet: "#c09aff",
  Mint: "#57dbb1",
  Amber: "#ffbe55",
  Rose: "#ff859f",
};
const Editing = createContext<{
  focus: string;
  change: (id: string, patch: Partial<Note["data"]>) => void;
  remove: (id: string) => void;
} | null>(null);

function Idea({ id, data, selected }: Pick<NodeProps<Note>, "id" | "data" | "selected">) {
  const editor = useContext(Editing);
  const heading = data.kind === "heading";
  const port = { width: 12, height: 12, background: data.color, border: "2px solid #18181b" };
  return (
    <div
      className="w-60 rounded-2xl border px-4 pb-4 shadow-xl focus-within:border-accent"
      style={{
        background: "linear-gradient(" + data.color + "18, transparent), #18181b",
        borderColor: selected ? data.color : data.color + "50",
      }}
    >
      <Handle type="target" position={Position.Left} style={port} />
      <div className="flex h-10 items-center gap-2">
        <span className="size-2 rounded-full" style={{ background: data.color }} />
        <span className="font-mono text-[10px] uppercase tracking-widest text-label2">
          {data.kind}
        </span>
        {editor && (
          <>
            <GripHorizontal size={16} className="mx-auto text-label3" />
            <button
              aria-label="Delete item"
              className="nodrag rounded p-1 text-label2 hover:text-danger"
              onClick={() => editor.remove(id)}
            >
              <Trash2 size={15} />
            </button>
          </>
        )}
      </div>
      {data.imagePath && <PlanningImage path={data.imagePath} caption={data.text} />}
      <textarea
        aria-label={data.imagePath ? "Image caption" : heading ? "Heading" : "Plan note"}
        autoFocus={editor?.focus === id}
        readOnly={!editor}
        value={data.text}
        maxLength={4000}
        rows={heading || data.imagePath ? 1 : 3}
        placeholder={
          data.imagePath ? "Add a caption" : heading ? "Add a heading" : "Write your idea..."
        }
        onChange={(e) => editor?.change(id, { text: e.target.value })}
        className={
          "nodrag nopan nowheel max-h-80 w-full resize-none bg-transparent [field-sizing:content] " +
          (heading
            ? "min-h-8 text-xl font-semibold"
            : data.imagePath
              ? "min-h-5 text-sm"
              : "min-h-16 text-sm leading-relaxed")
        }
      />
      {editor && (
        <div className="nodrag mt-2 flex gap-1">
          {Object.entries(palette).map(([name, color]) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={color === data.color}
              className="grid size-6 place-items-center rounded-full hover:bg-white/10"
              onClick={() => editor.change(id, { color })}
            >
              <span
                className="grid size-4 place-items-center rounded-full text-black"
                style={{ background: color }}
              >
                {color === data.color && <Check size={12} />}
              </span>
            </button>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Right} style={port} />
    </div>
  );
}
const nodeTypes = { idea: Idea };
const edgeOptions = {
  markerEnd: { type: MarkerType.ArrowClosed, color: "#8395ae" },
  style: { stroke: "#8395ae", strokeWidth: 1.6 },
};

function Canvas({ plan, projectId }: { plan: Plan; projectId: string }) {
  const { isOwner, setProjects } = useStore();
  const flow = useReactFlow<Note>();
  const container = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState("");
  const [drag, setDrag] = useState<Record<string, Point>>({});
  const [selected, setSelected] = useState(new Set<string>());
  const [history, setHistory] = useState<Plan[]>([]);
  const lastEdit = useRef("");
  function save(next: Plan, editing = "") {
    if (!isOwner || next === plan) return;
    if (!editing || editing !== lastEdit.current) setHistory((h) => [...h.slice(-39), plan]);
    lastEdit.current = editing;
    setProjects((ps) => ps.map((p) => (p.id === projectId ? { ...p, planning: next } : p)));
  }
  function undo() {
    const previous = history.at(-1);
    if (!previous || !isOwner) return;
    lastEdit.current = "";
    setHistory((h) => h.slice(0, -1));
    setSelected(new Set());
    setProjects((ps) => ps.map((p) => (p.id === projectId ? { ...p, planning: previous } : p)));
  }
  const uploading = usePlanningPaste(projectId, (paths) => add("image", paths));
  function add(kind: Note["data"]["kind"], paths: (string | undefined)[] = [undefined]) {
    const rect = container.current!.getBoundingClientRect();
    const center = flow.screenToFlowPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    const nodes = [...plan.nodes];
    const ids = new Set<string>();
    for (const imagePath of paths) {
      const position = placeNote({ ...plan, nodes }, center);
      const id = crypto.randomUUID();
      ids.add(id);
      nodes.push({
        id,
        position,
        type: "idea",
        data: { text: "", kind, imagePath, color: headingColor(kind) },
      });
    }
    const { id, position } = nodes[nodes.length - 1];
    save({ ...plan, nodes });
    setFocus(kind === "image" ? "" : id);
    setSelected(ids);
    void flow.setCenter(position.x + 120, position.y + 80, {
      zoom: Math.min(1, Math.max(0.85, flow.getZoom())),
    });
  }
  function remove(ids: Set<string>) {
    save(removeItems(plan, ids));
    setSelected(new Set());
  }
  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Planning</h1>
        {isOwner ? (
          <div className="flex items-center gap-2">
            <IconButton
              label="Undo last change"
              disabled={!history.length}
              className="disabled:opacity-30"
              onClick={undo}
            >
              <Undo2 size={17} />
            </IconButton>
            <IconButton
              label="Delete selection"
              disabled={!selected.size}
              className="disabled:opacity-30"
              onClick={() => remove(selected)}
            >
              <Trash2 size={17} />
            </IconButton>
            <Button onClick={() => add("heading")}>
              <Type size={16} />
              Heading
            </Button>
            <Button variant="primary" onClick={() => add("note")}>
              <StickyNote size={16} />
              Add note
            </Button>
          </div>
        ) : (
          <span className="text-sm text-label2">View only</span>
        )}
      </header>
      <div
        data-planning
        ref={container}
        className="devug-flow relative h-[calc(100dvh-300px)] min-h-[360px] overflow-hidden rounded-[18px] border border-white/10 bg-[#09090b] md:h-[calc(100dvh-200px)]"
      >
        <Editing.Provider
          value={
            isOwner
              ? {
                  focus,
                  remove: (id) => remove(new Set([id])),
                  change: (id, patch) => {
                    save(
                      {
                        ...plan,
                        nodes: plan.nodes.map((n) =>
                          n.id === id ? { ...n, data: { ...n.data, ...patch } } : n,
                        ),
                      },
                      "text" in patch ? id : "",
                    );
                  },
                }
              : null
          }
        >
          <ReactFlow<Note>
            className="dark"
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ maxZoom: 1 }}
            minZoom={0.15}
            maxZoom={2.5}
            nodes={plan.nodes.map((n) => ({
              ...n,
              position: drag[n.id] ?? n.position,
              selected: selected.has(n.id),
            }))}
            edges={plan.edges.map((e) => ({
              ...e,
              selected: selected.has(e.id),
              style: selected.has(e.id) ? { stroke: "#0A84FF", strokeWidth: 3 } : edgeOptions.style,
            }))}
            defaultEdgeOptions={edgeOptions}
            nodesDraggable={isOwner}
            nodesConnectable={isOwner}
            elementsSelectable={isOwner}
            deleteKeyCode={null}
            onConnect={({ source, target }) => save(connectNotes(plan, source, target))}
            onNodesChange={(changes) => {
              const positions = new Map<string, Point>();
              for (const c of changes) {
                if (c.type === "select") setSelected((old) => toggle(old, c.id, c.selected));
                if (c.type !== "position" || !c.position || !isOwner) continue;
                if (c.dragging) setDrag((old) => ({ ...old, [c.id]: c.position! }));
                else positions.set(c.id, c.position);
              }
              if (positions.size) {
                setDrag({});
                save({
                  ...plan,
                  nodes: plan.nodes.map((n) => ({
                    ...n,
                    position: positions.get(n.id) ?? n.position,
                  })),
                });
              }
            }}
            onEdgesChange={(changes) => {
              for (const c of changes)
                if (c.type === "select") setSelected((old) => toggle(old, c.id, c.selected));
            }}
          >
            <Background gap={22} size={1.2} color="#33333a" />
            <Controls showInteractive={false} />
            {plan.nodes.length > 0 && (
              <MiniMap
                className="hidden md:block"
                pannable
                zoomable
                nodeColor={(n) => String(n.data.color)}
                bgColor="#141416"
                maskColor="rgba(0,0,0,.48)"
              />
            )}
          </ReactFlow>
        </Editing.Provider>
        {!plan.nodes.length && (
          <div className="pointer-events-none absolute inset-0 grid place-content-center justify-items-center gap-3 text-center">
            <StickyNote size={32} className="text-accent" />
            <h2 className="text-lg font-semibold">
              {isOwner ? "Start with an idea" : "No plans yet"}
            </h2>
            {isOwner && (
              <p className="text-sm text-label2">
                Paste an image with <Shortcut keys={["Ctrl", "V"]} /> or start with a note.
              </p>
            )}
            {isOwner && (
              <Button className="pointer-events-auto" onClick={() => add("note")}>
                Add your first note
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-label2">
        {isOwner ? (
          <>
            {uploading ? (
              <span role="status">Uploading image... </span>
            ) : (
              <>
                Paste an image with <Shortcut keys={["Ctrl", "V"]} /> (PNG, JPG or WebP up to 5
                MB).{" "}
              </>
            )}
            Drag cards to arrange them. Drag from a right dot to a left dot to connect ideas. Select
            an arrow and use the trash button to remove it.
          </>
        ) : (
          "Drag the canvas to pan. Use the controls to zoom or fit the plan."
        )}
      </p>
    </>
  );
}

function headingColor(kind: Note["data"]["kind"]) {
  return kind === "heading" ? palette.Violet : palette.Blue;
}

function toggle(old: Set<string>, id: string, on: boolean) {
  const next = new Set(old);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}

export default function Planning() {
  const { currentProject: p, isOwner } = useStore();
  if (!p || !canOpenPlanning(p, isOwner)) return null;
  return (
    <ReactFlowProvider key={p.id}>
      <Canvas plan={p.planning ?? { nodes: [], edges: [] }} projectId={p.id} />
    </ReactFlowProvider>
  );
}
