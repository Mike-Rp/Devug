import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
import {
  Check,
  Diamond,
  Circle,
  Square,
  Triangle,
  Tag,
  Copy,
  FolderPlus,
  ImagePlus,
  Ellipsis,
  Pencil,
  ArrowUpRight,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { canOpenPlanning } from "../lib/project-types";
import { copyToClipboard } from "../lib/clipboard";
import { useStore, useMedia } from "../store";
import { preferPlanningList } from "../lib/planning";
import { CompactPlanning } from "../components/PlanningImage";
import { FolderCard, FolderEditor, type FolderNode } from "../components/PlanningFolder";
import {
  folderGrid,
  saveFolder,
  selectedFolderCards,
  nextFolderName,
  type PlanningFolder,
} from "../lib/planning";
import { PlanningImage, usePlanningPaste, uploadPlanningImage } from "../components/PlanningImage";
import {
  Button,
  IconButton,
  Shortcut,
  Modal,
  AnchoredMenu,
  MenuItem,
  useAnchor,
  useOutside,
} from "../ui";
import {
  type CardTag,
  groupPlanningTags,
  planningTags,
  editPlanningCard,
  updateCardLayout,
  type CardLayout,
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
const shapes = { Diamond, Circle, Square, Triangle };
function TagBadge({ tag, color }: { tag: CardTag; color: string }) {
  const Shape = shapes[tag.shape] ?? Diamond;
  return (
    <span
      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-[11px] font-semibold leading-4 tracking-wide"
      style={{ color, background: color + "14", borderColor: color + "44" }}
    >
      <Shape size={12} fill="currentColor" className="shrink-0" aria-label={tag.shape} />
      <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">{tag.label}</span>
    </span>
  );
}

function TagNavigator({
  plan,
  card,
  onEdit,
  onJump,
}: {
  plan: Plan;
  card?: Note;
  onEdit?: () => void;
  onJump: (nodes: Note[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const pos = useAnchor(open, trigger, 340, 268, "end");
  useOutside(open, [trigger, menu], () => setOpen(false));
  useEffect(() => {
    if (!open || !pos) return;
    menu.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [open, !!pos]);
  useEffect(() => {
    if (!open) return;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);
  const groups = useMemo(() => groupPlanningTags(plan), [plan.nodes]);
  return (
    <>
      <button
        ref={trigger}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="press inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-elev px-4 text-sm font-medium hover:bg-fill md:h-9"
      >
        <Tag size={16} />
        Tags
      </button>
      <AnchoredMenu
        open={open}
        pos={pos}
        menuRef={menu}
        role="group"
        label="Planning tags"
        className="w-[268px] p-1"
      >
        {card && onEdit && (
          <MenuItem
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          >
            <Pencil size={15} />
            {card.data.tag ? "Edit selected tag" : "Tag selected card"}
          </MenuItem>
        )}
        {groups.length > 0 ? (
          <>
            <p className="px-2.5 py-2 text-xs text-label2">Jump to tag</p>
            {groups.map(({ tag, nodes }) => (
              <MenuItem
                key={tag.shape + tag.label}
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                  onJump(nodes);
                }}
              >
                <TagBadge tag={tag} color={nodes[0].data.color} />
                <span className="ml-auto shrink-0 font-mono text-xs text-label2">
                  {nodes.length}
                </span>
              </MenuItem>
            ))}
          </>
        ) : (
          <p className="px-2.5 py-3 text-sm text-label2">
            No tags yet.{onEdit && !card && " Select a card to add a tag."}
          </p>
        )}
      </AnchoredMenu>
    </>
  );
}

function TagEditor({
  plan,
  data,
  change,
  focus,
}: {
  plan: Plan;
  data: Note["data"];
  change: (tag: CardTag | undefined) => void;
  focus: boolean;
}) {
  const tag = data.tag ?? { label: "", shape: "Diamond" };
  const tags = planningTags(plan);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor="planning-tag" className="text-sm text-label2">
          Tag (optional)
        </label>
        {tag.label && (
          <button
            className="text-xs text-label2 hover:text-white"
            onClick={() => change(undefined)}
          >
            Remove tag
          </button>
        )}
      </div>
      <input
        id="planning-tag"
        autoFocus={focus}
        className="block w-full rounded-xl bg-elev p-3 text-sm text-label"
        value={tag.label}
        maxLength={60}
        placeholder="KINGDOM EXPANSION EFFECT"
        onChange={(e) => change({ ...tag, label: e.target.value })}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Tag shape" className="flex gap-1">
          {Object.entries(shapes).map(([name, Shape]) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={tag.shape === name}
              className="grid size-8 place-items-center rounded-lg text-label2 hover:bg-white/10 aria-pressed:bg-accent/15 aria-pressed:text-accent"
              onClick={() => change({ ...tag, shape: name as CardTag["shape"] })}
            >
              <Shape size={16} />
            </button>
          ))}
        </div>
        {tag.label.trim() && <TagBadge tag={tag} color={data.color} />}
      </div>
      {tags.length > 0 && (
        <div className="flex max-h-24 flex-wrap items-center gap-1.5 overflow-auto">
          <span className="text-xs text-label2">Reuse</span>
          {tags.map((t) => (
            <button
              className="min-w-0 max-w-full hover:brightness-125"
              key={t.shape + t.label}
              onClick={() => change(t)}
            >
              <TagBadge tag={t} color={data.color} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Editing = createContext<{
  edit: (id: string, focusTag?: boolean) => void;
  remove: (id: string) => void;
  source: string;
  connect: (id: string) => void;
  toggleSelection: (id: string) => void;
} | null>(null);

function CopyNote({ text }: { text: string }) {
  const { toast } = useStore();
  return (
    <button
      type="button"
      title="Copy note text"
      aria-label="Copy note text"
      className="nodrag nopan rounded-lg p-1.5 text-label2 hover:bg-white/10 hover:text-white"
      onClick={async (event) => {
        event.stopPropagation();
        if (await copyToClipboard(text)) toast("Note copied");
        else toast("Couldn’t copy the note. Allow clipboard access and try again.", "info");
      }}
    >
      <Copy size={15} />
    </button>
  );
}

function Idea({ id, data, selected }: Pick<NodeProps<Note>, "id" | "data" | "selected">) {
  const editor = useContext(Editing);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const pos = useAnchor(open, trigger, 208, 172, "end");
  useOutside(open, [trigger, menu], () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  const port = { width: 12, height: 12, background: data.color, border: "2px solid #18181b" };
  return (
    <div
      className="relative w-60 rounded-2xl border px-4 pb-4 shadow-xl"
      style={{
        background: "linear-gradient(" + data.color + "18, transparent), #18181b",
        borderColor: selected || editor?.source === id ? data.color : data.color + "50",
      }}
    >
      <Handle type="target" position={Position.Left} style={port} />
      <div className="flex h-10 items-center gap-2">
        <span className="size-2 rounded-full" style={{ background: data.color }} />
        <span className="mr-auto font-mono text-[10px] uppercase tracking-widest text-label2">
          {data.kind}
        </span>
        {data.kind === "note" && <CopyNote text={data.text} />}
        {editor && !editor.source && (
          <>
            <button
              ref={trigger}
              aria-label={data.kind + " options"}
              aria-expanded={open}
              className="nodrag nopan -mr-2 rounded-lg p-1.5 text-label2 hover:bg-white/10 hover:text-white"
              onClick={() => setOpen(!open)}
            >
              <Ellipsis size={18} />
            </button>
            <AnchoredMenu
              open={open}
              pos={pos}
              menuRef={menu}
              role="group"
              label="Card actions"
              className="nodrag nopan p-1"
            >
              <MenuItem
                onClick={() => {
                  setOpen(false);
                  editor.edit(id);
                }}
              >
                <Pencil size={15} />
                Edit
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setOpen(false);
                  editor.edit(id, true);
                }}
              >
                <Tag size={15} />
                {data.tag ? "Edit tag" : "Add tag"}
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setOpen(false);
                  editor.connect(id);
                }}
              >
                <ArrowUpRight size={16} />
                Connect to...
              </MenuItem>
              <MenuItem
                danger
                onClick={() => {
                  setOpen(false);
                  editor.remove(id);
                }}
              >
                <Trash2 size={15} />
                Delete
              </MenuItem>
            </AnchoredMenu>
          </>
        )}
      </div>
      {data.tag && (
        <div className="mb-2 flex">
          <TagBadge tag={data.tag} color={data.color} />
        </div>
      )}
      {data.imagePath && (
        <div
          onClickCapture={(event) => {
            if (editor && (event.ctrlKey || event.metaKey)) {
              event.stopPropagation();
              editor.toggleSelection(id);
            }
          }}
        >
          <PlanningImage path={data.imagePath} caption={data.text} />
        </div>
      )}
      {data.text && (
        <p
          className={
            "max-h-80 overflow-auto whitespace-pre-wrap wrap-anywhere nowheel " +
            (data.kind === "heading" ? "text-xl font-semibold" : "text-sm leading-relaxed")
          }
        >
          {data.text}
        </p>
      )}
      {!data.text && !data.imagePath && <p className="text-sm text-label2">Untitled {data.kind}</p>}
      <Handle type="source" position={Position.Right} style={port} />
      {editor?.source && (
        <button
          className="nodrag nopan absolute inset-0 z-10 cursor-crosshair rounded-2xl border border-accent/50 hover:bg-accent/15 hover:ring-2 hover:ring-accent"
          aria-label={
            editor.source === id ? "Cancel connection" : "Connect to " + (data.text || data.kind)
          }
          onClick={() => editor.connect(id)}
        />
      )}
    </div>
  );
}
const nodeTypes = { idea: Idea, folder: FolderCard };
const edgeOptions = {
  markerEnd: { type: MarkerType.ArrowClosed, color: "#8395ae" },
  style: { stroke: "#8395ae", strokeWidth: 1.6 },
};

// Drag frames stay inside the surface so moving one card does not rebuild the editor context.
function BoardSurface({
  expanded,
  toggleFolder,
  manage,
  plan,
  selected,
  setSelected,
  isOwner,
  source,
  save,
}: {
  plan: Plan;
  selected: Set<string>;
  setSelected: React.Dispatch<React.SetStateAction<Set<string>>>;
  isOwner: boolean;
  source: string;
  save: (next: Plan) => void;
  expanded: Set<string>;
  toggleFolder: (id: string) => void;
  manage: (folder: PlanningFolder) => void;
}) {
  const compact = useContext(CompactPlanning);
  const [layout, setLayout] = useState<CardLayout>(new Map());
  const base = useMemo(
    () => plan.nodes.map((n) => ({ ...n, selected: selected.has(n.id) })),
    [plan.nodes, selected],
  );
  const { nodes, hidden } = useMemo(() => {
    const hidden = new Map<string, string>();
    const positions = new Map<string, Point>();
    const folders: FolderNode[] = (plan.folders ?? []).map((folder) => {
      const ids = new Set(folder.cards);
      const cards = base.filter((n) => ids.has(n.id));
      const position = layout.get(folder.id)?.position ?? folder.position;
      const open = expanded.has(folder.id);
      const grid = folderGrid(cards, layout);
      for (const [id, p] of grid.offsets) {
        if (open) positions.set(id, { x: position.x + p.x, y: position.y + p.y });
        else hidden.set(id, folder.id);
      }
      const width = open ? grid.width : 240;
      const height = open ? grid.height : cards.length > 3 ? 204 : 144;
      return {
        type: "folder",
        id: folder.id,
        position,
        width,
        height,
        selectable: false,
        connectable: false,
        zIndex: open ? 10 : 0,
        data: {
          folder,
          cards,
          open,
          width,
          height,
          color: "#6483bd",
          toggle: () => toggleFolder(folder.id),
          manage: isOwner ? () => manage(folder) : undefined,
        },
      };
    });
    const visible = base
      .filter((n) => !hidden.has(n.id))
      .map((n) => {
        const position = positions.get(n.id);
        if (position)
          return {
            ...n,
            position,
            draggable: false,
            zIndex: 12,
            measured: layout.get(n.id)?.measured,
          };
        const entry = layout.get(n.id);
        return entry
          ? {
              ...n,
              measured: entry.measured,
              position: entry.position ?? n.position,
              dragging: !!entry.position,
            }
          : n;
      });
    return { nodes: [...folders, ...visible], hidden };
  }, [base, layout, expanded, plan.folders, isOwner, toggleFolder, manage]);
  const edges = useMemo(
    () =>
      plan.edges
        .map((e) => ({
          ...e,
          source: hidden.get(e.source) ?? e.source,
          target: hidden.get(e.target) ?? e.target,
        }))
        .filter((e) => e.source !== e.target)
        .map((e) => ({
          ...e,
          zIndex: expanded.size ? 11 : 0,
          selected: selected.has(e.id),
          style: selected.has(e.id) ? { stroke: "#0A84FF", strokeWidth: 3 } : edgeOptions.style,
        })),
    [plan.edges, selected, hidden, expanded],
  );
  return (
    <ReactFlow<Note | FolderNode>
      className="dark"
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ maxZoom: 1 }}
      minZoom={0.15}
      maxZoom={2.5}
      nodes={nodes}
      edges={edges}
      defaultEdgeOptions={edgeOptions}
      nodesDraggable={isOwner}
      nodesConnectable={isOwner && !source}
      elementsSelectable={isOwner}
      multiSelectionKeyCode={["Control", "Meta"]}
      deleteKeyCode={null}
      onConnect={({ source, target }) => save(connectNotes(plan, source, target))}
      onNodesChange={(changes) => {
        const positions = new Map<string, Point>();
        const updates = Array.from(changes).filter(
          (c) => c.type === "dimensions" || c.type === "position",
        );
        if (updates.length) setLayout((old) => updateCardLayout(old, updates));
        for (const c of changes) {
          if (c.type === "select") setSelected((old) => toggle(old, c.id, c.selected));
          if (isOwner && c.type === "position" && c.position && !c.dragging)
            positions.set(c.id, c.position);
        }
        if (positions.size)
          save({
            ...plan,
            folders: plan.folders?.map((f) => ({
              ...f,
              position: positions.get(f.id) ?? f.position,
            })),
            nodes: plan.nodes.map((n) => {
              const position = positions.get(n.id);
              return position ? { ...n, position } : n;
            }),
          });
      }}
      onEdgesChange={(changes) => {
        for (const c of changes)
          if (c.type === "select") setSelected((old) => toggle(old, c.id, c.selected));
      }}
    >
      <Background gap={22} size={1.2} color="#33333a" />
      <Controls showInteractive={false} />
      {plan.nodes.length > 0 && !compact && (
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
  );
}

function Canvas({
  plan,
  projectId,
  showList,
}: {
  plan: Plan;
  projectId: string;
  showList?: () => void;
}) {
  const { isOwner, setProjects, live, toast } = useStore();
  const flow = useReactFlow<Note>();
  const container = useRef<HTMLDivElement>(null);

  const [selected, setSelected] = useState(new Set<string>());
  const [history, setHistory] = useState<Plan[]>([]);
  const [expanded, setExpanded] = useState(new Set<string>());
  const [folderDraft, manage] = useState<PlanningFolder | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  function toggleFolder(id: string) {
    setSource("");
    setSelected(new Set());
    const opening = !expanded.has(id);
    setExpanded(toggle(expanded, id, opening));
    if (opening)
      requestAnimationFrame(
        () => void flow.fitView({ nodes: [{ id }], maxZoom: 1, padding: 0.18 }),
      );
  }
  function newFolder() {
    const cards = selectedFolderCards(plan, selected);
    setSource("");
    manage({
      id: crypto.randomUUID(),
      name: "",
      cards,
      position: { x: 0, y: 0 },
    });
  }
  function submitFolder(folder: PlanningFolder) {
    if (!plan.folders?.some((f) => f.id === folder.id)) {
      const first = plan.nodes.find((n) => folder.cards.includes(n.id));
      if (!first) return;
      folder = { ...folder, position: first.position };
    }
    const next = saveFolder(plan, folder);
    // A removed card can return to the folder's former anchor.
    if (folder.cards.length) {
      const grouped = new Set(next.folders?.flatMap((f) => f.cards));
      const position = placeNote(
        {
          ...next,
          nodes: next.nodes.filter((n) => !grouped.has(n.id)),
          folders: next.folders?.filter((f) => f.id !== folder.id),
        },
        { x: folder.position.x + 120, y: folder.position.y + 80 },
      );
      folder = { ...folder, position };
    }
    save(saveFolder(plan, folder));
    setSelected(new Set());
    setExpanded(new Set());
    manage(null);
    if (folder.cards.length)
      void flow.setCenter(folder.position.x + 120, folder.position.y + 80, { zoom: 1 });
    else void flow.fitView({ maxZoom: 1 });
  }
  const [draft, setDraft] = useState<{ id?: string; data: Note["data"] } | null>(null);
  const [source, setSource] = useState("");
  const [focusTag, setFocusTag] = useState(false);
  const [shareTag, setShareTag] = useState(false);
  const [replacement, setReplacement] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!source) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSource("");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [source]);
  function save(next: Plan) {
    if (!isOwner || next === plan) return;
    setHistory((h) => [...h.slice(-39), plan]);
    setProjects((ps) => ps.map((p) => (p.id === projectId ? { ...p, planning: next } : p)));
  }
  function undo() {
    const previous = history.at(-1);
    if (!previous || !isOwner) return;
    setSource("");
    setHistory((h) => h.slice(0, -1));
    setSelected(new Set());
    setProjects((ps) => ps.map((p) => (p.id === projectId ? { ...p, planning: previous } : p)));
  }
  const {
    busy: uploading,
    previewUrls,
    upload,
  } = usePlanningPaste(projectId, (paths) =>
    add(paths.map((imagePath) => ({ kind: "image", imagePath, text: "", color: palette.Blue }))),
  );
  function add(items: Note["data"][]) {
    const rect = container.current!.getBoundingClientRect();
    const center = flow.screenToFlowPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    const nodes = [...plan.nodes];
    const ids = new Set<string>();
    for (const data of items) {
      const position = placeNote({ ...plan, nodes }, center);
      const id = crypto.randomUUID();
      ids.add(id);
      nodes.push({ id, position, type: "idea", data });
    }
    const { position } = nodes[nodes.length - 1];
    save({ ...plan, nodes });
    setSelected(ids);
    void flow.setCenter(position.x + 120, position.y + 80, {
      zoom: Math.min(1, Math.max(0.85, flow.getZoom())),
    });
  }
  function start(kind: "heading" | "note") {
    setSource("");
    setDraft({ data: { kind, text: "", color: headingColor(kind) } });
  }
  function closeEditor() {
    setError("");
    setFocusTag(false);
    setShareTag(false);
    setReplacement(null);
    setDraft(null);
  }
  const commit = useRef<((data: Note["data"]) => void) | null>(null);
  useLayoutEffect(() => {
    commit.current = (data) => {
      if (!draft?.id) add([data]);
      else {
        const node = plan.nodes.find((n) => n.id === draft.id);
        if (!node) {
          setError("This card was removed. Cancel to return to the board.");
          return;
        }
        save(editPlanningCard(plan, draft.id, data, shareTag));
      }
      closeEditor();
    };
  });
  const valid = !!draft && (draft.data.kind === "image" || !!draft.data.text.trim());
  async function submit() {
    if (!valid || saving || !draft) return;
    setSaving(true);
    try {
      const data = { ...draft.data };
      if (data.tag?.label.trim()) data.tag = { ...data.tag, label: data.tag.label.trim() };
      else delete data.tag;
      if (replacement) {
        const path = await uploadPlanningImage(
          replacement,
          projectId,
          live,
          previewUrls.current,
          () => mounted.current,
        );
        if (!path || !mounted.current) return;
        data.imagePath = path;
      }
      commit.current?.(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the image. Try again.");
    } finally {
      setSaving(false);
    }
  }
  function connect(id: string) {
    if (!source) {
      if (plan.nodes.length < 2) {
        toast("Add another card to connect these ideas.", "info");
        return;
      }
      setSelected(new Set([id]));
      setSource(id);
      return;
    }
    if (id !== source) {
      const next = connectNotes(plan, source, id);
      if (next === plan) toast("These cards are already connected.", "info");
      else save(next);
    }
    setSource("");
  }
  function remove(ids: Set<string>) {
    setSource("");
    save(removeItems(plan, ids));
    setSelected(new Set());
  }
  useEffect(() => {
    if (!isOwner || !selected.size || draft || folderDraft || source || saving) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const modifier = event.ctrlKey || event.metaKey;
      const group = modifier && event.key.toLowerCase() === "g";
      if (!group && (modifier || event.key !== "Backspace")) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target !== document.body && !container.current?.contains(target)) return;
      if (
        target.closest('input, textarea, select, [contenteditable], [role="textbox"]') ||
        document.querySelector('[role="dialog"], dialog[open], [data-anchored-menu]')
      )
        return;
      event.preventDefault();
      if (group) {
        const cards = selectedFolderCards(plan, selected);
        if (cards.length < 2) return toast("Select at least two notes or images to group.", "info");
        const name = nextFolderName(plan);
        submitFolder({ id: crypto.randomUUID(), name, cards, position: { x: 0, y: 0 } });
        toast("Grouped " + cards.length + " cards in " + name);
        return;
      }
      remove(selected);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  const selectedCard =
    selected.size === 1 ? plan.nodes.find((node) => selected.has(node.id)) : undefined;
  const tags = (
    <TagNavigator
      plan={plan}
      card={selectedCard}
      onEdit={
        isOwner
          ? () => {
              if (!selectedCard) return;
              setSource("");
              setFocusTag(true);
              setDraft({ id: selectedCard.id, data: selectedCard.data });
            }
          : undefined
      }
      onJump={(nodes) => {
        setSource("");
        setSelected(new Set());
        const ids = new Set(nodes.map((n) => n.id));
        setExpanded(
          new Set(plan.folders?.filter((f) => f.cards.some((id) => ids.has(id))).map((f) => f.id)),
        );
        requestAnimationFrame(
          () =>
            void flow.fitView({
              nodes,
              padding: 0.24,
              maxZoom: 1.25,
              duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300,
            }),
        );
      }}
    />
  );
  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Planning</h1>
        {showList && <Button onClick={showList}>List view</Button>}
        {isOwner ? (
          <div className="flex flex-wrap items-center gap-2">
            <IconButton
              label="Undo last change"
              disabled={!history.length}
              className="disabled:opacity-30"
              onClick={undo}
            >
              <Undo2 size={17} />
            </IconButton>
            <IconButton
              label="Delete selection (Backspace)"
              aria-keyshortcuts="Backspace"
              disabled={!selected.size}
              className="disabled:opacity-30"
              onClick={() => remove(selected)}
            >
              <Trash2 size={17} />
            </IconButton>
            {tags}
            <Button
              disabled={!plan.nodes.some((n) => n.data.kind !== "heading")}
              onClick={newFolder}
            >
              <FolderPlus size={16} />
              Folder
            </Button>
            <input
              type="file"
              hidden
              multiple
              accept="image/png,image/jpeg,image/webp"
              ref={picker}
              onChange={(e) => {
                upload.current(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            <Button disabled={uploading} onClick={() => picker.current?.click()}>
              <ImagePlus size={16} />
              {uploading ? "Uploading…" : "Upload images"}
            </Button>
            <Button onClick={() => start("heading")}>
              <Type size={16} />
              Heading
            </Button>
            <Button variant="primary" onClick={() => start("note")}>
              <StickyNote size={16} />
              Add note
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="text-sm text-label2">View only</span>
            {tags}
          </div>
        )}
      </header>
      {folderDraft && isOwner && (
        <FolderEditor
          plan={plan}
          folder={folderDraft}
          close={() => manage(null)}
          submit={submitFolder}
        />
      )}
      {draft && isOwner && (
        <Modal
          open
          title={(draft.id ? "Edit " : "New ") + draft.data.kind}
          onClose={() => {
            if (!saving) closeEditor();
          }}
          closeOnOutside={false}
          footer={
            <>
              <Button disabled={saving} onClick={closeEditor}>
                Cancel
              </Button>
              <Button variant="primary" disabled={!valid || saving} onClick={() => void submit()}>
                {saving ? "Saving..." : "Save"}
              </Button>
            </>
          }
        >
          <fieldset disabled={saving} className="space-y-4">
            {draft.data.imagePath && (
              <label className="block text-sm text-label2">
                Replace image
                <input
                  className="mt-2 block w-full text-xs file:mr-3 file:rounded-full file:bg-elev file:px-3 file:py-2 file:text-label"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    setError("");
                    setReplacement(e.target.files?.[0] ?? null);
                  }}
                />
              </label>
            )}
            <label className="block text-sm text-label2">
              {draft.data.imagePath
                ? "Caption (optional)"
                : draft.data.kind === "heading"
                  ? "Heading"
                  : "Note"}
              <textarea
                autoFocus={!focusTag}
                value={draft.data.text}
                maxLength={4000}
                rows={draft.data.kind === "note" ? 5 : 2}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    void submit();
                  }
                }}
                onChange={(e) =>
                  setDraft({ ...draft, data: { ...draft.data, text: e.target.value } })
                }
                className="mt-2 block w-full rounded-xl bg-elev p-3 text-label"
              />
            </label>
            <div className="flex items-center gap-2">
              {Object.entries(palette).map(([name, color]) => (
                <button
                  key={name}
                  aria-label={name}
                  aria-pressed={color === draft.data.color}
                  className="grid size-7 place-items-center rounded-full text-black"
                  style={{ background: color }}
                  onClick={() => setDraft({ ...draft, data: { ...draft.data, color } })}
                >
                  {color === draft.data.color && <Check size={16} />}
                </button>
              ))}
            </div>
            <TagEditor
              plan={plan}
              data={draft.data}
              focus={focusTag}
              change={(tag) => {
                if (!tag?.label.trim()) setShareTag(false);
                setDraft({ ...draft, data: { ...draft.data, tag } });
              }}
            />
            {draft.id &&
              draft.data.tag?.label.trim() &&
              plan.edges.some((e) => e.source === draft.id || e.target === draft.id) && (
                <label className="flex items-center gap-2 text-sm text-label2">
                  <input
                    type="checkbox"
                    checked={shareTag}
                    onChange={(e) => setShareTag(e.target.checked)}
                  />
                  Also tag connected cards without a tag
                </label>
              )}
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
          </fieldset>
        </Modal>
      )}
      {source && (
        <div
          className="mb-3 flex items-center justify-between rounded-xl bg-accent/10 px-4 py-2 text-sm"
          role="status"
        >
          Choose another card to connect.
          <Button size="sm" onClick={() => setSource("")}>
            Cancel
          </Button>
        </div>
      )}

      <div
        data-planning
        ref={container}
        className="devug-flow relative h-[calc(100dvh-300px)] min-h-[360px] overflow-hidden rounded-[18px] border border-white/10 bg-[#09090b] md:h-[calc(100dvh-200px)]"
      >
        <Editing.Provider
          value={
            isOwner
              ? {
                  source,
                  connect,
                  toggleSelection: (id) => setSelected((old) => toggle(old, id, !old.has(id))),
                  remove: (id) => remove(new Set([id])),
                  edit: (id, tag = false) => {
                    setFocusTag(tag);
                    const node = plan.nodes.find((n) => n.id === id);
                    if (node) setDraft({ id, data: node.data });
                  },
                }
              : null
          }
        >
          <BoardSurface
            {...{
              plan,
              selected,
              setSelected,
              isOwner,
              source,
              save,
              expanded,
              toggleFolder,
              manage,
            }}
          />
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
              <Button className="pointer-events-auto" onClick={() => start("note")}>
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
            Ctrl-click notes or images, then press <Shortcut keys={["Ctrl", "G"]} /> to group.{" "}
            Choose Connect to... in a card menu or drag from a right dot to a left dot. Select an
            arrow and use the trash button to remove it.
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

function PlanningList({ plan, showCanvas }: { plan: Plan; showCanvas: () => void }) {
  const [limit, setLimit] = useState(20);
  const folders = new Map(plan.folders?.flatMap((f) => f.cards.map((id) => [id, f.name] as const)));
  return (
    <>
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-[28px] font-semibold tracking-tight">Planning</h1>
        <Button onClick={showCanvas}>Open canvas</Button>
      </header>
      <p className="mb-4 text-sm text-label2">
        List view · Open the canvas to edit and arrange cards.
      </p>
      <div className="grid gap-3">
        {plan.nodes.slice(0, limit).map(({ id, data }) => (
          <article key={id} className="min-w-0 rounded-2xl border border-white/10 bg-[#19191d] p-4">
            <div className="mb-2 flex items-center gap-2 text-sm text-label2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: data.color }} />
              <span className="truncate capitalize">
                {data.kind}
                {folders.has(id) && " · " + folders.get(id)}
              </span>
              <span className="ml-auto" />
              {data.kind === "note" && <CopyNote text={data.text} />}
            </div>
            {data.tag && <TagBadge tag={data.tag} color={data.color} />}
            {data.imagePath && <PlanningImage path={data.imagePath} caption={data.text} />}
            {data.text && (
              <p className="max-h-80 overflow-auto whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">
                {data.text}
              </p>
            )}
          </article>
        ))}
      </div>
      {plan.nodes.length > limit && (
        <Button className="mt-4" onClick={() => setLimit((n) => n + 20)}>
          Show more
        </Button>
      )}
    </>
  );
}

function ProjectPlanning({ plan, projectId }: { plan: Plan; projectId: string }) {
  const compact = useMedia("(max-width: 767px), (pointer: coarse)");
  const [list, setList] = useState(() => preferPlanningList(plan));
  return (
    <CompactPlanning.Provider value={compact}>
      {compact && list && plan.nodes.length > 0 ? (
        <PlanningList plan={plan} showCanvas={() => setList(false)} />
      ) : (
        <ReactFlowProvider>
          <Canvas
            plan={plan}
            projectId={projectId}
            showList={compact && plan.nodes.length ? () => setList(true) : undefined}
          />
        </ReactFlowProvider>
      )}
    </CompactPlanning.Provider>
  );
}

export default function Planning() {
  const { currentProject: p, isOwner } = useStore();
  if (!p || !canOpenPlanning(p, isOwner)) return null;
  return (
    <ProjectPlanning key={p.id} plan={p.planning ?? { nodes: [], edges: [] }} projectId={p.id} />
  );
}
