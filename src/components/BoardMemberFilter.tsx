import { Check } from "lucide-react";
import { Avatar, cx } from "../ui";
import type { Member } from "../data";

/** The filter owns interaction; its Avatar is intentionally display-only. */
export default function BoardMemberFilter({
  member,
  mine,
  active,
  dimmed,
  mobile,
  onToggle,
}: {
  member: Member;
  mine: boolean;
  active: boolean;
  dimmed: boolean;
  mobile: boolean;
  onToggle: () => void;
}) {
  const hint = mine
    ? active
      ? "Showing only my tasks. Click to clear"
      : "Show only my tasks"
    : active
      ? `Showing tasks assigned to ${member.name}. Click to clear`
      : `Show tasks assigned to ${member.name}`;
  return (
    <button
      type="button"
      data-board-member-filter
      aria-label={hint}
      aria-pressed={active}
      title={hint}
      onClick={onToggle}
      className="board-member-filter group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full md:h-7 md:w-7"
    >
      <span
        data-filter-photo
        className={cx(
          "relative inline-flex shrink-0 rounded-full transition-opacity duration-150",
          dimmed
            ? "opacity-40 group-hover:opacity-80 group-focus-visible:opacity-100"
            : "opacity-100",
        )}
      >
        <Avatar id={member.id} size={mobile ? 30 : 24} interactive={false} showTooltip={false} />
      </span>
      {active && (
        <span
          aria-hidden
          className="pointer-events-none absolute -right-0.5 -bottom-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-accent text-white"
        >
          <Check className="h-2 w-2" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}
