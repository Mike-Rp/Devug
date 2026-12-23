import { useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { FolderOpen, ChevronUp, Pencil, StickyNote } from "lucide-react";
import { Button, Modal } from "../ui";
import type { PlanningFolder, Note, Plan } from "../lib/planning";
import { PlanningImage } from "./PlanningImage";

export type FolderNode = Node<
  {
    folder: PlanningFolder;
    cards: Note[];
    open: boolean;
    width: number;
    height: number;
    color: string;
    toggle: () => void;
    manage?: () => void;
  },
  "folder"
>;

function Tile({ card }: { card: Note }) {
  return (
    <span
      className="grid size-full place-items-center overflow-hidden rounded-lg bg-white/10"
      style={{ color: card.data.color }}
    >
      {card.data.imagePath ? (
        <PlanningImage path={card.data.imagePath} caption="" thumbnail />
      ) : (
        <StickyNote size={18} />
      )}
    </span>
  );
}

export function FolderCard({
  data: { folder, cards, open, width, height, toggle, manage },
}: NodeProps<FolderNode>) {
  return (
    <div
      className="rounded-3xl border border-white/15 bg-[#19191d] p-3 shadow-xl"
      style={{ width, height }}
    >
      {!open && (
        <>
          <Handle
            type="target"
            position={Position.Left}
            isConnectable={false}
            style={{ opacity: 0 }}
          />
          <Handle
            type="source"
            position={Position.Right}
            isConnectable={false}
            style={{ opacity: 0 }}
          />
        </>
      )}
      <div className="flex items-center gap-2">
        <FolderOpen size={18} className="shrink-0 text-accent" />
        <button
          aria-expanded={open}
          title={folder.name}
          className="min-w-0 flex-1 truncate text-left text-sm font-semibold hover:text-accent"
          onClick={toggle}
        >
          {folder.name}
        </button>
        <span className="font-mono text-xs text-label2">{cards.length}</span>
        {manage && (
          <button
            className="nodrag nopan rounded-lg p-2 text-label2 hover:bg-white/10 hover:text-white"
            aria-label="Manage folder"
            title="Manage folder"
            onClick={manage}
          >
            <Pencil size={15} />
          </button>
        )}
        {open && (
          <button className="nodrag nopan p-2" aria-label="Collapse folder" onClick={toggle}>
            <ChevronUp size={16} />
          </button>
        )}
      </div>
      {!open && (
        <button
          aria-label={"Open folder " + folder.name}
          className="mt-2 grid w-full grid-cols-3 auto-rows-[52px] gap-2 rounded-2xl bg-white/5 p-3 hover:bg-white/10"
          onClick={toggle}
        >
          {cards.slice(0, 6).map((card, i) =>
            i === 5 && cards.length > 6 ? (
              <span key={card.id} className="grid place-items-center text-sm text-label2">
                +{cards.length - 5}
              </span>
            ) : (
              <Tile key={card.id} card={card} />
            ),
          )}
        </button>
      )}
    </div>
  );
}

export function FolderEditor({
  plan,
  folder,
  close,
  submit,
}: {
  plan: Plan;
  folder: PlanningFolder;
  close: () => void;
  submit: (folder: PlanningFolder) => void;
}) {
  const [name, setName] = useState(folder.name);
  const [picked, setPicked] = useState(new Set(folder.cards));
  const existing = plan.folders?.some((f) => f.id === folder.id);
  const cards = plan.nodes.filter((n) => n.data.kind !== "heading");
  const ids = cards.filter((n) => picked.has(n.id)).map((n) => n.id);
  const parents = new Map(plan.folders?.flatMap((f) => f.cards.map((id) => [id, f] as const)));
  return (
    <Modal
      open
      title={existing ? "Manage folder" : "New folder"}
      onClose={close}
      footer={
        <>
          {existing && (
            <button
              className="mr-auto text-sm text-label2 hover:text-white"
              title="Keep all cards on the canvas"
              onClick={() => submit({ ...folder, cards: [] })}
            >
              Ungroup
            </button>
          )}
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!name.trim() || !ids.length}
            onClick={() => submit({ ...folder, name: name.trim(), cards: ids })}
          >
            {existing ? "Save" : "Create folder"}
          </Button>
        </>
      }
    >
      <label className="block text-sm text-label2">
        Folder name
        <input
          autoFocus
          className="mt-2 block w-full rounded-xl bg-elev p-3 text-label"
          value={name}
          maxLength={80}
          placeholder="Game concepts"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <p className="mb-2 mt-5 text-sm text-label2">
        Choose notes and images · {ids.length} selected
      </p>
      <div className="max-h-[40dvh] overflow-auto">
        {cards.map((card, i) => {
          const parent = parents.get(card.id);
          return (
            <label
              key={card.id}
              className="flex cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-white/5"
            >
              <input
                type="checkbox"
                className="size-4 shrink-0"
                checked={picked.has(card.id)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(card.id);
                  else next.delete(card.id);
                  setPicked(next);
                }}
              />
              <span className="size-11 shrink-0">
                <Tile card={card} />
              </span>
              <span className="min-w-0 text-sm">
                <span className="line-clamp-2 wrap-anywhere">
                  {card.data.text || "Image " + (i + 1)}
                </span>
                {parent && parent.id !== folder.id && (
                  <span className="text-xs text-label2">Move from {parent.name}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
