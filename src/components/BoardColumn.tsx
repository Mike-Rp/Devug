import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { motion, useReducedMotion } from "motion/react";
import { ChevronUp, Plus } from "lucide-react";
import type { Status, Task } from "../data";
import { cx, STATUS_COLOR, SPRING } from "../ui";
import {
  BOARD_CARD_LIMIT,
  BOARD_SCROLL_THRESHOLD,
  BOARD_VIRTUAL_THRESHOLD,
  cardOffsets,
  visibleCardRange,
} from "../lib/board-columns";

export type RenderBoardCard = (task: Task, virtual?: boolean) => ReactNode;
export default function BoardColumn({
  status,
  tasks,
  expanded,
  over,
  tablet,
  onExpand,
  onList,
  onAdd,
  renderCard,
  empty,
  revealId,
}: {
  status: Status;
  tasks: Task[];
  expanded: boolean;
  over: boolean;
  tablet: boolean;
  onExpand: (expanded: boolean) => void;
  onList: () => void;
  onAdd: () => void;
  renderCard: RenderBoardCard;
  empty: ReactNode;
  revealId?: string | null;
}) {
  const reduced = useReducedMotion(),
    id = useId(),
    bodyId = `board-cards-${id}`;
  const header = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    inner = useRef<HTMLDivElement>(null);
  const revealed = useRef<string | null>(null);
  const [height, setHeight] = useState<number>();
  const shown = expanded;
  const taskKey = tasks.map((task) => task.id).join("\0");
  const all = shown ? tasks : tasks.slice(0, BOARD_CARD_LIMIT);
  const scrolling = shown && tasks.length > BOARD_SCROLL_THRESHOLD;
  const virtual = scrolling && tasks.length >= BOARD_VIRTUAL_THRESHOLD;
  useLayoutEffect(() => {
    const element = inner.current;
    if (!element) return;
    const measure = () => setHeight(element.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!scrolling && scroll.current) scroll.current.scrollTop = 0;
  }, [scrolling]);
  useEffect(() => {
    if (!revealId) {
      revealed.current = null;
      return;
    }
    if (virtual || revealed.current === revealId) return;
    const card = [...(scroll.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])].find(
      (card) => card.dataset.card === revealId,
    );
    if (card) {
      card.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
      revealed.current = revealId;
    }
  }, [revealId, shown, virtual, taskKey, reduced]);
  const toggle = (button: HTMLButtonElement) => {
    const next = !shown;
    onExpand(next);
    if (!next) {
      if (scroll.current) scroll.current.scrollTop = 0;
      requestAnimationFrame(() => {
        header.current?.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
        button.focus({ preventScroll: true });
      });
    }
  };
  return (
    <motion.section
      data-col={status}
      aria-label={`${status}, ${tasks.length} tasks`}
      initial={false}
      animate={{ height: height ?? "auto" }}
      transition={{ duration: reduced ? 0 : 0.22, ease: "easeInOut" }}
      className={cx(
        "relative min-h-[200px] overflow-hidden rounded-[18px] transition-colors duration-150",
        over ? "bg-accent/[0.08] ring-1 ring-accent/50" : "bg-white/[0.025]",
        tablet && "w-[300px] shrink-0 snap-start",
      )}
    >
      <div ref={inner} className="min-h-[200px] p-2">
        <div
          ref={scroll}
          data-col-scroll={status}
          className={cx(
            "thin-scroll relative",
            scrolling && "max-h-[min(70vh,720px)] overflow-y-auto overscroll-contain",
          )}
          tabIndex={scrolling ? 0 : undefined}
          aria-label={scrolling ? `${status} tasks, scrollable` : undefined}
        >
          <div
            ref={header}
            data-col-header={status}
            className={cx(
              "flex h-10 scroll-mt-20 items-center gap-2 px-2",
              scrolling && "sticky top-0 z-10 bg-[#101012]",
            )}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[status] }} />
            <span className="text-[14px] font-semibold">{status}</span>
            <motion.span
              key={tasks.length}
              initial={reduced ? false : { scale: 1.35 }}
              animate={{ scale: 1 }}
              transition={SPRING}
              className="rounded-full bg-white/8 px-2 py-px font-mono text-[12px] text-label2"
            >
              {tasks.length}
            </motion.span>
            <div className="flex-1" />
            <button
              aria-label={`Add task to ${status}`}
              onClick={onAdd}
              className="press inline-flex h-8 w-8 items-center justify-center rounded-full text-label3 hover:bg-white/8 hover:text-label"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div id={bodyId} className="flex min-h-0 flex-col gap-2">
            {virtual ? (
              <VirtualCards
                tasks={tasks}
                scroll={scroll}
                renderCard={renderCard}
                revealId={revealId}
              />
            ) : (
              all.map((task) => renderCard(task))
            )}
            {!tasks.length && empty}
          </div>
        </div>
        {tasks.length > BOARD_CARD_LIMIT && (
          <div className="flex flex-col items-start gap-1 px-2 pb-1 pt-2">
            <button
              type="button"
              aria-expanded={shown}
              aria-controls={bodyId}
              onClick={(event) => toggle(event.currentTarget)}
              className="press inline-flex min-h-9 items-center gap-1.5 rounded px-1 text-[13px] text-accent outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-accent"
            >
              {shown ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Show less
                </>
              ) : (
                `+${tasks.length - BOARD_CARD_LIMIT} more`
              )}
            </button>
            <button
              type="button"
              onClick={onList}
              className="min-h-7 rounded px-1 text-xs text-label2 outline-none hover:text-accent focus-visible:ring-2 focus-visible:ring-accent"
            >
              View all in List
            </button>
          </div>
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {shown || tasks.length <= BOARD_CARD_LIMIT
            ? "all tasks shown"
            : `${tasks.length - BOARD_CARD_LIMIT} more tasks hidden`}
        </p>
      </div>
    </motion.section>
  );
}

function VirtualCards({
  tasks,
  scroll,
  renderCard,
  revealId,
}: {
  tasks: Task[];
  scroll: React.RefObject<HTMLDivElement | null>;
  renderCard: RenderBoardCard;
  revealId?: string | null;
}) {
  const sizes = useRef(new Map<string, number>()),
    root = useRef<HTMLDivElement>(null),
    [revision, resize] = useState(0);
  const [viewport, setViewport] = useState({ top: 0, height: 600 });
  const revealed = useRef<string | null>(null);
  const ids = tasks.map((task) => task.id),
    key = ids.join("\0");
  const offsets = useMemo(() => cardOffsets(ids, sizes.current), [key, revision]);
  const range = visibleCardRange(offsets, Math.max(0, viewport.top - 40), viewport.height);
  useLayoutEffect(() => {
    const element = scroll.current;
    if (!element) return;
    const update = () => setViewport({ top: element.scrollTop, height: element.clientHeight });
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [scroll]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.measure!;
        const height =
          entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height;
        if (sizes.current.get(id) !== height) {
          sizes.current.set(id, height);
          changed = true;
        }
      }
      if (changed) resize((value) => value + 1);
    });
    root.current
      ?.querySelectorAll("[data-measure]")
      .forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [range.start, range.end, key]);
  useEffect(() => {
    if (!revealId) {
      revealed.current = null;
      return;
    }
    if (revealed.current === revealId) return;
    const index = ids.indexOf(revealId);
    if (index >= 0 && scroll.current) {
      revealed.current = revealId;
      scroll.current.scrollTop = offsets[index];
      root.current?.closest("[data-col]")?.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
  }, [revealId, key]);
  return (
    <div
      ref={root}
      className="relative shrink-0"
      style={{ height: offsets[offsets.length - 1] }}
      data-virtual-board
    >
      {tasks.slice(range.start, range.end).map((task, index) => (
        <div
          key={task.id}
          data-measure={task.id}
          className="absolute inset-x-0"
          style={{ top: offsets[index + range.start] }}
        >
          {renderCard(task, true)}
        </div>
      ))}
    </div>
  );
}
