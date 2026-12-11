import { useId, useLayoutEffect, useRef, useState } from "react";
import MarkdownContent from "./MarkdownContent";

export default function RemarksEditor({
  value,
  onChange,
  detail = false,
}: {
  value: string;
  onChange: (text: string) => void;
  detail?: boolean;
}) {
  const [mode, setMode] = useState<"Write" | "Preview">(detail ? "Preview" : "Write");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const label = useId();
  useLayoutEffect(() => {
    const field = textarea.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(312, Math.max(120, field.scrollHeight))}px`;
  }, [value, mode]);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <label
          id={label}
          htmlFor={`${label}-write`}
          className="text-[13px] font-medium text-label2"
        >
          {detail ? "Remarks" : "Remarks (optional)"}
        </label>
        <div
          role="tablist"
          aria-label="Remarks editor mode"
          className="flex rounded-lg bg-white/[.06] p-0.5"
        >
          {(["Write", "Preview"] as const).map((option) => (
            <button
              type="button"
              role="tab"
              aria-selected={mode === option}
              id={`${label}-${option}-tab`}
              aria-controls={mode === option ? `${label}-${option === "Write" ? "write" : "Preview-panel"}` : undefined}
              key={option}
              onClick={() => setMode(option)}
              className={`rounded-md px-2 py-1 text-xs ${mode === option ? "bg-white/10 text-white" : "text-label2"}`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
      {mode === "Write" ? (
        <textarea
          ref={textarea}
          id={`${label}-write`}
          role="tabpanel"
          aria-labelledby={`${label}-Write-tab`}
          rows={4}
          autoFocus={detail}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Context, notes, acceptance criteria…"
          className="task-detail-input w-full resize-none rounded-[10px] bg-white/[.04] px-3.5 py-3 text-[15px] leading-6 text-label outline-none placeholder:text-label3 focus-visible:ring-1 focus-visible:ring-accent"
          style={{ maxHeight: 312 }}
        />
      ) : (
        <div
          role="tabpanel"
          id={`${label}-Preview-panel`}
          aria-labelledby={`${label}-Preview-tab`}
          tabIndex={0}
          onClick={(event) => {
            if (detail && !(event.target as HTMLElement).closest("a,input")) setMode("Write");
          }}
          onKeyDown={(event) => {
            if (
              detail &&
              event.target === event.currentTarget &&
              (event.key === "Enter" || event.key === " ")
            ) {
              event.preventDefault();
              setMode("Write");
            }
          }}
          className={`min-h-[120px] rounded-[10px] bg-white/[.04] p-3.5 ${detail ? "cursor-text" : ""}`}
        >
          {value ? (
            <MarkdownContent text={value} />
          ) : (
            <span className="text-sm text-label3">
              {detail ? "Click to add remarks…" : "Nothing to preview yet."}
            </span>
          )}
        </div>
      )}
      <p className="text-xs text-label3">Markdown supported.</p>
    </div>
  );
}
