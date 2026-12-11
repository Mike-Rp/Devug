import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { STATUSES, type Status, type Task } from "../data";

/** Change the collapsed card limit here. */
export const BOARD_CARD_LIMIT = 3;
export const BOARD_SCROLL_THRESHOLD = 15;
export const BOARD_VIRTUAL_THRESHOLD = 100;
export const BOARD_DRAG_EXPAND_DELAY = 400;
export type ColumnOrder = Record<Status, string[]>;
export type ExpandedColumns = Record<Status, boolean>;
export interface ColumnPreferences {
  expanded: ExpandedColumns;
  order: ColumnOrder;
}
export const columnStorageKey = (user: string, project: string) =>
  `devug.board.columns.v1.${encodeURIComponent(user)}.${encodeURIComponent(project)}`;
const emptyOrder = () =>
  Object.fromEntries(STATUSES.map((status) => [status, [] as string[]])) as ColumnOrder;
export function readColumnPreferences(raw: string | null): ColumnPreferences {
  const result = {
    expanded: Object.fromEntries(STATUSES.map((status) => [status, false])) as ExpandedColumns,
    order: emptyOrder(),
  };
  try {
    const data = JSON.parse(raw ?? "null");
    for (const status of STATUSES) {
      result.expanded[status] = data?.expanded?.[status] === true;
      result.order[status] = Array.isArray(data?.order?.[status])
        ? [
            ...new Set<string>(
              data.order[status].filter((id: unknown) => typeof id === "string").slice(0, 10000),
            ),
          ]
        : [];
    }
  } catch {}
  return result;
}
export function orderedColumn(tasks: readonly Task[], status: Status, order: ColumnOrder): Task[] {
  const rank = new Map(order[status].map((id, index) => [id, index]));
  return tasks
    .filter((task) => task.status === status)
    .sort(
      (a, b) =>
        (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );
}
/** New/imported and status-changed cards lead their destination, preserving batch order. */
export function reconcileColumnOrder(
  previous: readonly Task[],
  next: readonly Task[],
  order: ColumnOrder,
  placed: ReadonlyMap<string, Status> = new Map(),
): ColumnOrder {
  const before = new Map(previous.map((task) => [task.id, task.status])),
    result = emptyOrder();
  for (const status of STATUSES) {
    const arrivals = next
      .filter(
        (task) =>
          task.status === status &&
          before.get(task.id) !== status &&
          placed.get(task.id) !== status,
      )
      .map((task) => task.id);
    const arriving = new Set(arrivals);
    result[status] = [
      ...arrivals,
      ...orderedColumn(next, status, order)
        .map((task) => task.id)
        .filter((id) => !arriving.has(id)),
    ];
  }
  return result;
}
export function placeCard(
  order: ColumnOrder,
  id: string,
  status: Status,
  anchor: string | null,
  before: boolean,
): ColumnOrder {
  const next = Object.fromEntries(
    STATUSES.map((column) => [column, order[column].filter((value) => value !== id)]),
  ) as ColumnOrder;
  const index = anchor ? next[status].indexOf(anchor) : -1;
  next[status].splice(index < 0 ? next[status].length : index + (before ? 0 : 1), 0, id);
  return next;
}
export function useBoardColumns(tasks: Task[], user: string, project: string) {
  const key = columnStorageKey(user, project);
  const [preferences, setPreferences] = useState(() => {
    let raw = null;
    try {
      raw = localStorage.getItem(key);
    } catch {}
    const saved = readColumnPreferences(raw);
    return { ...saved, order: reconcileColumnOrder(tasks, tasks, saved.order) };
  });
  const current = useRef(preferences),
    previous = useRef(tasks),
    placements = useRef(new Map<string, Status>());
  const update = useCallback((change: (value: ColumnPreferences) => ColumnPreferences) => {
    current.current = change(current.current);
    setPreferences(current.current);
  }, []);
  useLayoutEffect(() => {
    const order = reconcileColumnOrder(
      previous.current,
      tasks,
      current.current.order,
      placements.current,
    );
    previous.current = tasks;
    for (const [id, status] of placements.current)
      if (tasks.some((task) => task.id === id && task.status === status))
        placements.current.delete(id);
    if (JSON.stringify(order) !== JSON.stringify(current.current.order))
      update((value) => ({ ...value, order }));
  }, [tasks, update]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(preferences));
    } catch {}
  }, [key, preferences]);
  const expand = useCallback(
    (status: Status, value: boolean) =>
      update((previous) => ({ ...previous, expanded: { ...previous.expanded, [status]: value } })),
    [update],
  );
  const place = useCallback(
    (id: string, status: Status, anchor: string | null, before: boolean) => {
      placements.current.set(id, status);
      update((value) => ({ ...value, order: placeCard(value.order, id, status, anchor, before) }));
    },
    [update],
  );
  return { ...preferences, expand, place };
}

/** Variable-height virtualization shares these offsets with reveal/scroll logic. */
export function cardOffsets(
  ids: readonly string[],
  sizes: ReadonlyMap<string, number>,
  estimate = 160,
) {
  const offsets = [0];
  for (const id of ids) offsets.push(offsets[offsets.length - 1] + (sizes.get(id) ?? estimate) + 8);
  return offsets;
}
export function visibleCardRange(
  offsets: readonly number[],
  top: number,
  height: number,
  overscan = 3,
) {
  const count = Math.max(0, offsets.length - 1);
  let low = 0,
    high = count;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (offsets[middle + 1] <= top) low = middle + 1;
    else high = middle;
  }
  const start = Math.max(0, low - overscan);
  high = low;
  while (high < count && offsets[high] < top + height) high++;
  return { start, end: Math.min(count, high + overscan) };
}
