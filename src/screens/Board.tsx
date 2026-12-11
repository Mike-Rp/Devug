import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import BoardColumn from "../components/BoardColumn";
import {
  BOARD_CARD_LIMIT,
  BOARD_DRAG_EXPAND_DELAY,
  orderedColumn,
  useBoardColumns,
} from "../lib/board-columns";
import {
  ArrowRightLeft,
  Check,
  ChevronDown,
  Copy,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  Search,
  SquareKanban,
  X,
  MoreHorizontal,
  FileInput,
} from "lucide-react";
import ImportRecordsModal from "../components/ImportRecordsModal";
import { useTaskImportConfig } from "../lib/importer/tasks";
import { ME, STATUSES, TYPES, type Status, type Task, type TaskType } from "../data";
import { useIsMobile, useMedia, useProjectTasks, useStore } from "../store";
import { PageHeader } from "../shell";
import {
  AnchoredMenu,
  Avatar,
  Button,
  CheckCircle,
  Checkbox,
  CompletionCaption,
  CompletionMark,
  TaskTitle,
  DueChip,
  EmptyState,
  MenuItem,
  Modal,
  Mono,
  PrIcon,
  SMOOTH,
  SPRING,
  STATUS_COLOR,
  Segmented,
  SeverityBadge,
  TypeTag,
  cx,
  isDueToday,
  isOverdue,
  typeIcon,
  useAnchor,
  useOutside,
} from "../ui";

type QuickView = "All" | "Today" | "Overdue" | "My tasks";
const QUICK_VIEWS: QuickView[] = ["All", "Today", "Overdue", "My tasks"];
/** Today = due today, or something I'm actively working on. */
const QUICK: Record<QuickView, (t: Task) => boolean> = {
  All: () => true,
  Today: (t) =>
    (t.status !== "Done" && isDueToday(t.due)) || (t.status === "In Progress" && t.assignee === ME),
  Overdue: (t) => isOverdue(t.due, t.status === "Done"),
  "My tasks": (t) => t.assignee === ME,
};

interface DragState {
  id: string;
  w: number;
  over: Status | null;
  from: Status;
  dropping?: boolean;
  anchor?: string | null;
  before?: boolean;
}

export default function Board() {
  const s = useStore();
  return <ProjectBoard key={`${ME}:${s.project}`} />;
}
function ProjectBoard() {
  const s = useStore();
  const importConfig = useTaskImportConfig();
  const [importOpen, setImportOpen] = useState(false);
  const projectTasks = useProjectTasks();
  const columns = useBoardColumns(projectTasks, ME, s.project);
  const reduced = useReducedMotion();
  const [filterOverrides, setFilterOverrides] = useState<Partial<Record<Status, boolean>>>({});
  const [revealCard, setRevealCard] = useState<string | null>(null);
  useEffect(() => {
    if (!revealCard) return;
    const timer = setTimeout(() => setRevealCard(null), 800);
    return () => clearTimeout(timer);
  }, [revealCard]);
  const seenTasks = useRef(projectTasks);
  const mobile = useIsMobile();
  const desktop = useMedia("(min-width: 1024px)");
  const [q, setQ] = useState("");
  const [types, setTypes] = useState<TaskType[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  useEffect(() => {
    if (s.boardPerson) {
      setPeople([s.boardPerson]);
      setView("All");
      s.setBoardPerson(null);
    }
  }, [s.boardPerson, s.setBoardPerson]);
  const [tab, setTab] = useState<Status>("In Progress");
  const [view, setView] = useState<QuickView>("All");
  const [layout, setLayout] = useState<"Board" | "List">("Board");
  const [listTab, setListTab] = useState<Status>("In Progress");

  // Home's stat chips open the board with a preset applied.
  const { boardPreset, setBoardPreset } = s;
  useEffect(() => {
    if (!boardPreset) return;
    setQ("");
    setPeople([]);
    if (boardPreset === "bugs") {
      setView("All");
      setTypes(["Bug"]);
    } else {
      setTypes([]);
      setView(boardPreset === "today" ? "Today" : "Overdue");
    }
    setBoardPreset(null);
  }, [boardPreset, setBoardPreset]);
  const [moveFor, setMoveFor] = useState<Task | null>(null);
  const [ctx, setCtx] = useState<{ task: Task; x: number; y: number } | null>(null);

  // Search + members narrow everything; quick-view and type counts are computed against the other filters.
  const base = useMemo(
    () =>
      projectTasks.filter(
        (t) =>
          (people.length === 0 || (!!t.assignee && people.includes(t.assignee))) &&
          (!q.trim() || `${t.id} ${t.title}`.toLowerCase().includes(q.trim().toLowerCase())),
      ),
    [projectTasks, people, q],
  );
  const pool = useMemo(() => base.filter(QUICK[view]), [base, view]);
  const typed = useMemo(
    () => base.filter((t) => types.length === 0 || types.includes(t.type)),
    [base, types],
  );
  const filtered = useMemo(() => typed.filter(QUICK[view]), [typed, view]);
  const quickCounts = Object.fromEntries(
    QUICK_VIEWS.map((v) => [v, typed.filter(QUICK[v]).length]),
  ) as Record<QuickView, number>;
  const toggle = (t: Task) => {
    s.toggleDone(t.id);
    s.toast(
      t.status === "Done" ? `${t.id} reopened` : `${t.id} done`,
      t.status === "Done" ? "info" : "success",
    );
  };

  const byStatus = (st: Status) => orderedColumn(filtered, st, columns.order);
  const counts = Object.fromEntries(STATUSES.map((st) => [st, byStatus(st).length])) as Record<
    Status,
    number
  >;
  const hasFilters = types.length > 0 || people.length > 0 || q.trim() !== "" || view !== "All";
  const clear = () => {
    setTypes([]);
    setPeople([]);
    setQ("");
    setView("All");
  };
  const filterKey = JSON.stringify([q, types, people, view]);
  useLayoutEffect(() => setFilterOverrides({}), [filterKey]);
  const expanded = (status: Status) =>
    filterOverrides[status] ?? (hasFilters || columns.expanded[status]);
  const expandColumn = useCallback(
    (status: Status, value = true) => {
      columns.expand(status, value);
      setFilterOverrides((previous) => ({ ...previous, [status]: value }));
    },
    [columns.expand],
  );
  useEffect(() => {
    const previous = new Map(seenTasks.current.map((task) => [task.id, task.status]));
    const arrivals = projectTasks.filter(
      (task) => previous.get(task.id) !== task.status && task.id !== dragRef.current?.id,
    );
    seenTasks.current = projectTasks;
    for (const status of new Set(arrivals.map((task) => task.status))) {
      const element = [...document.querySelectorAll<HTMLElement>("[data-col-scroll]")].find(
        (element) => element.dataset.colScroll === status,
      );
      if (element) element.scrollTop = 0;
    }
    const mine = arrivals.find((task) => task.reporter === ME);
    if (mine) setTab(mine.status);
  }, [projectTasks]);
  const handledReveal = useRef("");
  const revealTaskId = s.boardRevealId ?? s.openTaskId;
  useEffect(() => {
    if (!revealTaskId) return;
    const task = s.tasks.find((task) => task.id === revealTaskId);
    if (!task) return;
    if (task.project !== s.project) {
      s.setProject(task.project);
      return;
    }
    const key = `${task.id}:${task.status}`;
    if (handledReveal.current === key) return;
    handledReveal.current = key;
    if (s.boardRevealId || !filtered.some((item) => item.id === task.id)) {
      setTypes([]);
      setPeople([]);
      setQ("");
      setView("All");
    }
    setTab(task.status);
    setListTab(task.status);
    if (s.boardRevealId) setLayout("Board");
    if (
      s.boardRevealId ||
      byStatus(task.status).findIndex((item) => item.id === task.id) >= BOARD_CARD_LIMIT
    )
      expandColumn(task.status);
    setRevealCard(task.id);
    s.setBoardRevealId(null);
  }, [
    revealTaskId,
    projectTasks,
    s.tasks,
    s.project,
    s.setProject,
    s.boardRevealId,
    s.setBoardRevealId,
    expandColumn,
  ]);

  /* ---- pointer drag & drop (desktop + tablet) ---- */
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const pending = useRef<{
    task: Task;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
    w: number;
    type: string;
    timer?: number;
  } | null>(null);
  const suppressClick = useRef(false);
  const gx = useMotionValue(0);
  const gy = useMotionValue(0);
  const grot = useMotionValue(0);
  const gscale = useMotionValue(1);
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!drag?.over || drag.dropping || expanded(drag.over)) return;
    const status = drag.over,
      timer = setTimeout(() => expandColumn(status), BOARD_DRAG_EXPAND_DELAY);
    return () => clearTimeout(timer);
  }, [drag?.over, drag?.dropping, columns.expanded, filterOverrides, hasFilters, expandColumn]);
  useEffect(() => {
    if (!drag || drag.dropping) return;
    let frame = 0;
    const scroll = () => {
      const d = dragRef.current;
      if (!d || d.dropping) return;
      const area = [...document.querySelectorAll<HTMLElement>("[data-col-scroll]")].find(
        (element) => element.dataset.colScroll === d.over,
      );
      if (area && area.scrollHeight > area.clientHeight) {
        const box = area.getBoundingClientRect(),
          y = pointer.current.y;
        if (y < box.top + 60) area.scrollTop -= 12;
        else if (y > box.bottom - 60) area.scrollTop += 12;
      } else if (pointer.current.y < 90) window.scrollBy(0, -10);
      else if (pointer.current.y > window.innerHeight - 60) window.scrollBy(0, 10);
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [Boolean(drag), drag?.dropping]);

  const startDrag = (x: number, y: number) => {
    const p = pending.current;
    if (!p) return;
    pointer.current = { x, y };
    gx.set(x - p.ox);
    gy.set(y - p.oy);
    const d: DragState = { id: p.task.id, w: p.w, over: p.task.status, from: p.task.status };
    dragRef.current = d;
    setDrag(d);
    animate(grot, 2, reduced ? { duration: 0 } : SPRING);
    animate(gscale, 1.04, reduced ? { duration: 0 } : SPRING);
    navigator.vibrate?.(8);
  };

  useEffect(() => {
    const colAt = (x: number, y: number) => {
      const el = document.elementsFromPoint(x, y).find((e) => (e as HTMLElement).dataset?.col) as
        | HTMLElement
        | undefined;
      return (el?.dataset.col as Status) ?? null;
    };
    const slotAt = (status: Status | null, y: number, id: string) => {
      const column = [...document.querySelectorAll<HTMLElement>("[data-col]")].find(
        (element) => element.dataset.col === status,
      );
      const cards = [...(column?.querySelectorAll<HTMLElement>("[data-card]") ?? [])].filter(
        (element) => element.dataset.card !== id,
      );
      const next = cards.find((element) => {
        const box = element.getBoundingClientRect();
        return y < box.top + box.height / 2;
      });
      return { anchor: next?.dataset.card ?? cards.at(-1)?.dataset.card ?? null, before: !!next };
    };
    const move = (e: PointerEvent) => {
      const p = pending.current;
      if (!p) return;
      if (dragRef.current?.dropping) return;
      if (!dragRef.current) {
        const dist = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
        if (p.type === "mouse" && dist > 5) startDrag(e.clientX, e.clientY);
        else if (p.type !== "mouse" && dist > 10) {
          clearTimeout(p.timer);
          pending.current = null;
        }
        return;
      }
      gx.set(e.clientX - p.ox);
      gy.set(e.clientY - p.oy);
      pointer.current = { x: e.clientX, y: e.clientY };
      const over = colAt(e.clientX, e.clientY);
      const slot = slotAt(over, e.clientY, dragRef.current.id);
      if (
        over !== dragRef.current.over ||
        slot.anchor !== dragRef.current.anchor ||
        slot.before !== dragRef.current.before
      ) {
        dragRef.current = { ...dragRef.current, over, ...slot };
        setDrag(dragRef.current);
      }
    };
    const up = (event: PointerEvent) => {
      const p = pending.current;
      if (p) clearTimeout(p.timer);
      const d = dragRef.current;
      pending.current = null;
      if (!d || d.dropping) {
        if (!d) setDrag(null);
        return;
      }
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 50);
      const target = d.over ?? d.from;
      if (d.over) {
        const slot = slotAt(d.over, event.clientY, d.id);
        columns.place(d.id, d.over, slot.anchor, slot.before);
        expandColumn(d.over);
        setRevealCard(d.id);
      }
      if (target !== d.from) s.moveTask(d.id, target);
      const done: DragState = { ...d, over: null, dropping: true };
      dragRef.current = done;
      setDrag(done);
      // After React places the card in its new column, spring the ghost into that slot,
      // carrying the pointer's release velocity so there is no seam.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const el = document.querySelector(`[data-card="${d.id}"]`);
          const r = el?.getBoundingClientRect();
          const spring = { type: "spring" as const, bounce: 0.2, duration: reduced ? 0 : 0.4 };
          const finish = () => {
            dragRef.current = null;
            setDrag(null);
          };
          if (!r) return finish();
          Promise.all([
            animate(gx, r.left, { ...spring, velocity: gx.getVelocity() }),
            animate(gy, r.top, { ...spring, velocity: gy.getVelocity() }),
            animate(grot, 0, spring),
            animate(gscale, 1, spring),
          ]).then(finish);
        }),
      );
    };
    const cancel = () => {
      clearTimeout(pending.current?.timer);
      pending.current = null;
      dragRef.current = null;
      setDrag(null);
    };
    const touchmove = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("touchmove", touchmove, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("touchmove", touchmove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.moveTask, columns.place, expandColumn, reduced]);

  const onCardDown = (e: React.PointerEvent, task: Task) => {
    if (mobile || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button,[data-member-profile]")) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    pending.current = {
      task,
      sx: e.clientX,
      sy: e.clientY,
      ox: e.clientX - r.left,
      oy: e.clientY - r.top,
      w: r.width,
      type: e.pointerType,
    };
    if (e.pointerType !== "mouse") {
      const x = e.clientX,
        y = e.clientY;
      pending.current.timer = window.setTimeout(() => startDrag(x, y), 280);
    }
  };

  const navOrder = STATUSES.flatMap((st) => byStatus(st)).map((t) => t.id);
  const open = (t: Task) => {
    if (!suppressClick.current) s.openTask(t.id, navOrder);
  };
  const dragTask = drag ? projectTasks.find((t) => t.id === drag.id) : null;

  const renderCard = (t: Task, virtual = false) => (
    <motion.div
      key={t.id}
      data-card={t.id}
      data-task-item
      layoutId={virtual ? undefined : `card-${t.id}`}
      layout={virtual || reduced ? false : "position"}
      transition={SPRING}
      onPointerDown={(e) => onCardDown(e, t)}
      onClick={() => open(t)}
      onContextMenu={(e) => {
        if (mobile) return;
        e.preventDefault();
        setCtx({ task: t, x: e.clientX, y: e.clientY });
      }}
      className={cx(
        "press relative scroll-mt-12 cursor-grab overflow-hidden rounded-[14px] bg-card select-none hover:bg-[#232326] active:cursor-grabbing",
        t.status === "Done" &&
          "before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:bg-done",
        t.id === drag?.id &&
          (drag.dropping ? "opacity-0" : "opacity-30 outline-1 outline-accent/50 outline-dashed"),
      )}
      style={{ touchAction: mobile ? "auto" : "pan-y" }}
    >
      <CardBody
        t={t}
        onToggle={() => toggle(t)}
        onMove={mobile ? () => setMoveFor(t) : undefined}
        onMenu={!mobile ? (x, y) => setCtx({ task: t, x, y }) : undefined}
      />
    </motion.div>
  );
  const column = (st: Status) => {
    const list = byStatus(st),
      isOver = drag?.over === st;
    return (
      <BoardColumn
        key={st}
        status={st}
        tasks={list}
        expanded={expanded(st)}
        over={isOver}
        tablet={!desktop && !mobile}
        onExpand={(value) => expandColumn(st, value)}
        onList={() => {
          setLayout("List");
          setListTab(st);
        }}
        onAdd={() => s.setNewTask({ status: st })}
        renderCard={renderCard}
        revealId={list.some((task) => task.id === revealCard) ? revealCard : null}
        empty={
          <div
            className={cx(
              "flex flex-1 flex-col items-center justify-center rounded-[14px] border border-dashed px-4 py-8 text-center text-[13px] transition-colors",
              isOver ? "border-accent/60 text-accent" : "border-white/10 text-label3",
            )}
          >
            {isOver
              ? "Drop to move here"
              : hasFilters
                ? "Nothing matches here"
                : "Nothing here yet"}
            {!isOver && !hasFilters && (
              <>
                <button
                  onClick={() => s.setNewTask({ status: st })}
                  className="mt-2 h-9 text-accent"
                >
                  + Add task
                </button>
                {st === "To Do" && (
                  <button
                    disabled={!importConfig.canCreate}
                    onClick={() => setImportOpen(true)}
                    className="text-xs text-label2 hover:text-accent"
                  >
                    or import a list
                  </button>
                )}
              </>
            )}
          </div>
        }
      />
    );
  };

  const project = s.projects.find((p) => p.id === s.project)?.name;
  const listCounts = Object.fromEntries(
    STATUSES.map((st) => [st, filtered.filter((t) => t.status === st).length]),
  ) as Record<Status, number>;
  const listRows = filtered.filter((t) => t.status === listTab);

  return (
    <>
      <PageHeader
        title="Board"
        sub={
          <>
            {project} · {filtered.length} tasks
            <span className="text-label3"> · tick the circle when something's done</span>
          </>
        }
        actions={
          <>
            <Button
              variant="secondary"
              disabled={!importConfig.canCreate}
              onClick={() => setImportOpen(true)}
            >
              <FileInput className="h-4 w-4" />
              Import
            </Button>
            <Button
              variant="primary"
              onClick={() => s.setNewTask({ status: mobile ? tab : "To Do" })}
            >
              <Plus className="h-4 w-4" /> New task
            </Button>
          </>
        }
      />

      {projectTasks.length === 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STATUSES.map((st) => (
            <section
              key={st}
              aria-label={`${st}, empty`}
              className="flex min-h-[200px] flex-col rounded-[16px] border border-dashed border-white/[0.12] p-3 lg:min-h-[420px]"
            >
              <header className="mb-3 flex items-center gap-2 px-1 text-[13px] font-medium text-label2">
                <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[st] }} />
                {st}
                <span className="font-mono text-label3">0</span>
              </header>
              {st === "To Do" && (
                <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
                  <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-[12px] bg-white/[0.05] text-label3">
                    <SquareKanban className="h-5 w-5" />
                  </span>
                  <div className="text-[14px] font-medium">No tasks yet</div>
                  <button
                    onClick={() => s.setNewTask({ status: "To Do" })}
                    className="press mt-2 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-accent hover:bg-accent/10"
                  >
                    <Plus className="h-4 w-4" /> Add the first task
                  </button>
                  <button
                    disabled={!importConfig.canCreate}
                    onClick={() => setImportOpen(true)}
                    className="text-xs text-label2 hover:text-accent"
                  >
                    or import a list
                  </button>
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Segmented
              id="quick-view"
              options={QUICK_VIEWS}
              value={view}
              onChange={setView}
              counts={quickCounts}
              className="no-scrollbar max-w-full overflow-x-auto"
            />
            <div className="flex-1" />
            <div
              className="inline-flex rounded-[10px] bg-white/[0.07] p-[3px]"
              role="tablist"
              aria-label="View"
            >
              {(["Board", "List"] as const).map((l) => (
                <button
                  key={l}
                  role="tab"
                  aria-selected={layout === l}
                  onClick={() => setLayout(l)}
                  className={cx(
                    "relative inline-flex h-10 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium md:h-8",
                    layout === l ? "text-label" : "text-label2 hover:text-label",
                  )}
                >
                  {layout === l && (
                    <motion.span
                      layoutId="seg-board-layout"
                      transition={SMOOTH}
                      className="absolute inset-0 rounded-[8px] bg-[#636366]/60"
                    />
                  )}
                  <span className="relative inline-flex items-center gap-1.5">
                    {l === "Board" ? (
                      <LayoutGrid className="h-4 w-4" />
                    ) : (
                      <List className="h-4 w-4" />
                    )}
                    {l}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <FilterBar
            q={q}
            setQ={setQ}
            types={types}
            setTypes={setTypes}
            people={people}
            setPeople={setPeople}
            pool={pool}
            hasFilters={hasFilters}
            clear={clear}
            mobile={mobile}
          />

          {filtered.length === 0 ? (
            <div className="rounded-[20px] bg-card">
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No tasks match these filters"
                line="Try loosening a filter, or start something new."
                action={
                  <div className="flex gap-2">
                    <Button variant="primary" onClick={clear}>
                      Clear filters
                    </Button>
                    <Button onClick={() => s.setNewTask({ status: "To Do" })}>New task</Button>
                  </div>
                }
              />
            </div>
          ) : layout === "List" ? (
            <ListView
              rows={listRows}
              tab={listTab}
              setTab={setListTab}
              counts={listCounts}
              onOpen={(t) =>
                s.openTask(
                  t.id,
                  listRows.map((x) => x.id),
                )
              }
              onToggle={toggle}
              onAdd={() => s.setNewTask({ status: listTab })}
            />
          ) : (
            <>
              {mobile ? (
                <>
                  <Segmented
                    id="board-tab"
                    options={STATUSES}
                    value={tab}
                    onChange={setTab}
                    counts={counts}
                    className="no-scrollbar mb-4 flex w-full overflow-x-auto"
                  />
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div
                      key={tab}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                    >
                      {column(tab)}
                    </motion.div>
                  </AnimatePresence>
                </>
              ) : desktop ? (
                <div className="grid grid-cols-4 items-start gap-3">{STATUSES.map(column)}</div>
              ) : (
                <div className="no-scrollbar -mx-6 flex snap-x snap-mandatory scroll-px-6 items-start gap-3 overflow-x-auto px-6 pb-4">
                  {STATUSES.map(column)}
                </div>
              )}
            </>
          )}
        </>
      )}

      {importOpen && (
        <ImportRecordsModal
          key={s.project}
          config={importConfig}
          onClose={() => setImportOpen(false)}
          onCreated={() => {
            clear();
            setTab("To Do");
            setListTab("To Do");
          }}
        />
      )}
      {/* Drag ghost (follows the pointer 1:1, respecting grab offset) */}
      {drag && dragTask && (
        <motion.div
          className={cx(
            "pointer-events-none fixed top-0 left-0 z-[90] rounded-[14px] transition-[background-color,box-shadow] duration-300",
            drag.dropping ? "bg-card" : "bg-elev",
          )}
          style={{
            x: gx,
            y: gy,
            rotate: grot,
            scale: gscale,
            width: drag.w,
            boxShadow: drag.dropping
              ? "none"
              : "0 30px 60px -12px rgba(0,0,0,0.8), 0 0 0 0.5px rgba(255,255,255,0.12)",
          }}
        >
          <CardBody t={dragTask} />
        </motion.div>
      )}

      {/* Desktop context menu */}
      <AnimatePresence>
        {ctx && <ContextMenu ctx={ctx} onClose={() => setCtx(null)} />}
      </AnimatePresence>

      {/* Mobile move-to sheet */}
      <Modal
        open={!!moveFor}
        onClose={() => setMoveFor(null)}
        title={moveFor ? `Move ${moveFor.id} to…` : ""}
      >
        <div className="overflow-hidden rounded-[14px] bg-white/[0.05] [&>*+*]:hairline-t">
          {STATUSES.map((st) => (
            <button
              key={st}
              disabled={moveFor?.status === st}
              onClick={() => {
                if (moveFor) {
                  s.moveTask(moveFor.id, st);
                  s.toast(`Moved to ${st}`);
                  setTab(st);
                }
                setMoveFor(null);
              }}
              className="flex h-[52px] w-full items-center gap-3 px-4 text-left text-[17px] disabled:text-label3"
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[st] }} />
              <span className="flex-1">{st}</span>
              {moveFor?.status === st && <Check className="h-5 w-5 text-accent" />}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}

const PILL_SPRING = { type: "spring" as const, bounce: 0, duration: 0.25 };
const pillCls = (active: boolean) =>
  cx(
    "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full text-[13px] font-medium transition-colors duration-150 md:h-9",
    active ? "bg-accent/15 text-accent" : "bg-elev text-label2 hover:text-label",
  );

function FilterBar({
  q,
  setQ,
  types,
  setTypes,
  people,
  setPeople,
  pool,
  hasFilters,
  clear,
  mobile,
}: {
  q: string;
  setQ: (v: string) => void;
  types: TaskType[];
  setTypes: React.Dispatch<React.SetStateAction<TaskType[]>>;
  people: string[];
  setPeople: React.Dispatch<React.SetStateAction<string[]>>;
  pool: Task[];
  hasFilters: boolean;
  clear: () => void;
  mobile: boolean;
}) {
  const { team } = useStore();
  const [open, setOpen] = useState(false);
  const pill = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const pos = useAnchor(open, pill, 4 * 36 + 64, 240);
  const close = useCallback(() => setOpen(false), []);
  useOutside(open, [pill, menu], close);
  const togglePerson = (id: string) =>
    setPeople((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const toggleType = (t: TaskType) =>
    setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const typeLabel =
    types.length === 0
      ? "Type"
      : types.length === 1
        ? `Type: ${types[0]}`
        : `Type: ${types.length}`;

  return (
    <div className="no-scrollbar -mx-4 mb-5 flex items-center gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      {/* Search */}
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-label3" />
        <input
          ref={searchRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQ("")}
          placeholder="Search title or DVG-ID"
          aria-label="Search tasks"
          className="focus-ring h-11 w-52 rounded-full bg-elev pr-9 pl-9 outline-none transition-shadow placeholder:text-label3 md:h-9 md:w-56 md:text-[13px]"
        />
        <AnimatePresence>
          {q && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={PILL_SPRING}
              onClick={() => {
                setQ("");
                searchRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full md:h-6 md:w-6"
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-label3 text-black">
                <X className="h-3 w-3" strokeWidth={2.5} />
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Type */}
      <motion.div
        ref={pill}
        layout="size"
        transition={PILL_SPRING}
        className={pillCls(types.length > 0 || open)}
      >
        <motion.button
          whileTap={{ scale: 0.97 }}
          transition={PILL_SPRING}
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          className={cx("flex h-full items-center gap-1.5 pl-3.5", types.length ? "pr-1" : "pr-3")}
        >
          {typeLabel}
          {types.length === 0 && (
            <ChevronDown className={cx("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
          )}
        </motion.button>
        {types.length > 0 && (
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => setTypes([])}
            aria-label="Clear type filter"
            className="mr-1 flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent/20 md:h-7 md:w-7"
          >
            <X className="h-3.5 w-3.5" />
          </motion.button>
        )}
      </motion.div>
      <AnchoredMenu open={open} pos={pos} menuRef={menu} role="menu" className="!w-[240px]">
        <div
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
            }
          }}
        >
          {TYPES.map((ty) => {
            const n = pool.filter((t) => t.type === ty).length;
            const on = types.includes(ty);
            return (
              <button
                key={ty}
                role="menuitemcheckbox"
                aria-checked={on}
                onClick={() => toggleType(ty)}
                className="flex h-11 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] text-label outline-none hover:bg-white/8 focus-visible:bg-white/8 md:h-9"
              >
                <Checkbox checked={on} />
                <span className="flex w-5 justify-center">{typeIcon(ty)}</span>
                <span className="flex-1">{ty}</span>
                <span className="font-mono text-[12px] text-label3 tabular-nums">{n}</span>
              </button>
            );
          })}
          <div className="mt-1.5 flex items-center justify-between border-t border-white/8 px-1 pt-1.5">
            <button
              onClick={() => setTypes([])}
              disabled={!types.length}
              className="h-9 px-1.5 text-[14px] text-label2 hover:text-label disabled:text-label3"
            >
              Clear
            </button>
            <button
              onClick={() => setOpen(false)}
              className="h-9 px-1.5 text-[14px] font-semibold text-accent"
            >
              Done
            </button>
          </div>
        </div>
      </AnchoredMenu>

      {/* Members */}
      <div className="flex shrink-0 items-center gap-1 rounded-full bg-white/[0.05] p-1">
        {team.map((m) => {
          const on = people.includes(m.id);
          return (
            <motion.button
              key={m.id}
              whileTap={{ scale: 0.92 }}
              transition={PILL_SPRING}
              aria-pressed={on}
              aria-label={`Filter by ${m.name}${m.id === ME ? " (you)" : ""}`}
              onClick={() => togglePerson(m.id)}
              className={cx(
                "group relative flex h-9 w-9 items-center justify-center rounded-full transition-opacity duration-150 md:h-7 md:w-7",
                on ? "opacity-100" : people.length ? "opacity-40 hover:opacity-80" : "opacity-100",
              )}
            >
              <span
                className={cx(
                  "rounded-full transition-shadow duration-150",
                  on && "shadow-[0_0_0_2px_#000,0_0_0_4px_#0A84FF]",
                )}
              >
                <Avatar id={m.id} size={mobile ? 30 : 24} />
              </span>
              <span className="menu-material pointer-events-none absolute top-[calc(100%+8px)] left-1/2 z-30 hidden -translate-x-1/2 !rounded-[6px] !px-2 !py-1 text-[12px] font-medium whitespace-nowrap text-label opacity-0 transition-opacity group-hover:opacity-100 md:block">
                {m.name}
                {m.id === ME && " (you)"}
              </span>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {hasFilters && (
          <motion.button
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            whileTap={{ scale: 0.97 }}
            transition={PILL_SPRING}
            onClick={clear}
            className="h-11 shrink-0 rounded-full px-3 text-[13px] font-medium text-accent hover:bg-accent/10 md:h-9"
          >
            Clear all
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

function CardBody({
  t,
  onMove,
  onMenu,
  onToggle,
}: {
  t: Task;
  onMove?: () => void;
  onMenu?: (x: number, y: number) => void;
  onToggle?: () => void;
}) {
  const done = t.status === "Done";
  return (
    <div className="p-3.5">
      <div className="flex items-center gap-2">
        <Mono className="text-label3">{t.id}</Mono>
        <TypeTag type={t.type} />
        {t.severity && t.status !== "Done" && t.severity !== "Low" && (
          <SeverityBadge s={t.severity} />
        )}
        <div className="flex-1" />
        {onMenu && (
          <button
            aria-label="Task actions"
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              onMenu(r.right - 200, r.bottom + 6);
            }}
            className="press -my-1 -mr-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-label3 hover:bg-white/10 hover:text-label"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="mt-2.5 flex items-start gap-2.5">
        {onToggle ? (
          <span className="mt-px">
            <CheckCircle
              done={done}
              onToggle={onToggle}
              label={done ? `Reopen ${t.id}` : `Mark ${t.id} as done`}
            />
          </span>
        ) : (
          <span className="mt-px">
            <CompletionMark done={done} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <TaskTitle task={t} className="block text-[15px] leading-snug font-medium" />
          <CompletionCaption task={t} />
        </div>
      </div>
      <div className="mt-3.5 flex items-center gap-3 text-[12px] text-label2">
        <Avatar id={t.assignee} size={22} />
        <DueChip due={t.due} done={done} />
        {t.pr && <PrIcon n={t.pr} />}
        <div className="flex-1" />
        {onMove && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onMove();
            }}
            className="press -my-2 -mr-1.5 inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-accent"
          >
            <ArrowRightLeft className="h-4 w-4" /> Move to…
          </button>
        )}
      </div>
    </div>
  );
}

function ContextMenu({
  ctx,
  onClose,
}: {
  ctx: { task: Task; x: number; y: number };
  onClose: () => void;
}) {
  const s = useStore();
  useEffect(() => {
    const on = () => onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    setTimeout(() => window.addEventListener("pointerdown", on), 0);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", on, true);
    return () => {
      window.removeEventListener("pointerdown", on);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", on, true);
    };
  }, [onClose]);
  const x = Math.min(ctx.x, window.innerWidth - 216);
  const y = Math.min(ctx.y, window.innerHeight - 300);
  return (
    <motion.div
      className="menu-material fixed z-[95] w-[200px]"
      style={{ left: x, top: y, transformOrigin: "top left" }}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: "spring", bounce: 0, duration: 0.25 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <MenuItem
        onClick={() => {
          s.openTask(ctx.task.id);
          onClose();
        }}
      >
        <FolderOpen className="h-4 w-4 text-label2" /> Open
      </MenuItem>
      <MenuItem
        onClick={() => {
          s.copy(ctx.task.id, `${ctx.task.id} copied`);
          onClose();
        }}
      >
        <Copy className="h-4 w-4 text-label2" /> Copy ID
      </MenuItem>
      <div className="mx-2.5 my-1 h-px bg-sep" />
      <div className="px-2.5 pt-1 pb-0.5 text-[12px] text-label3">Move to</div>
      {STATUSES.map((st) => (
        <MenuItem
          key={st}
          active={ctx.task.status === st}
          onClick={() => {
            s.moveTask(ctx.task.id, st);
            onClose();
          }}
        >
          <span className="flex w-5 justify-center">
            <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[st] }} />
          </span>{" "}
          {st}
        </MenuItem>
      ))}
    </motion.div>
  );
}

function ListView({
  rows,
  tab,
  setTab,
  counts,
  onOpen,
  onToggle,
  onAdd,
}: {
  rows: Task[];
  tab: Status;
  setTab: (s: Status) => void;
  counts: Record<Status, number>;
  onOpen: (t: Task) => void;
  onToggle: (t: Task) => void;
  onAdd: () => void;
}) {
  return (
    <div>
      <Segmented
        id="list-tab"
        options={STATUSES}
        value={tab}
        onChange={setTab}
        counts={counts}
        className="no-scrollbar mb-4 flex w-full overflow-x-auto sm:inline-flex sm:w-auto"
      />
      <div className="overflow-hidden rounded-[20px] bg-card">
        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center text-[14px] text-label2">
            Nothing in {tab} right now.
            <div>
              <button onClick={onAdd} className="mt-2 h-9 text-accent">
                + Add task
              </button>
            </div>
          </div>
        ) : (
          <ul className="[&>li+li]:hairline-t">
            <AnimatePresence initial={false}>
              {rows.map((t) => {
                const done = t.status === "Done";
                return (
                  <motion.li
                    key={t.id}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={SMOOTH}
                    data-task-item
                    onClick={() => onOpen(t)}
                    className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-white/[0.04] md:px-5"
                  >
                    <CheckCircle
                      done={done}
                      onToggle={() => onToggle(t)}
                      label={done ? `Reopen ${t.id}` : `Mark ${t.id} as done`}
                    />
                    <Mono className="hidden w-14 shrink-0 text-label3 sm:block">{t.id}</Mono>
                    <span className="flex w-5 shrink-0 justify-center">{typeIcon(t.type)}</span>
                    <span className="min-w-0 flex-1">
                      <TaskTitle task={t} className="block truncate text-[15px]" />
                      <CompletionCaption task={t} />
                    </span>
                    {t.severity && !done && t.severity !== "Low" && (
                      <span className="hidden md:block">
                        <SeverityBadge s={t.severity} />
                      </span>
                    )}
                    <DueChip
                      due={t.due}
                      done={done}
                      className="hidden w-24 shrink-0 sm:inline-flex"
                    />
                    <Avatar id={t.assignee} size={24} />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </div>
  );
}
