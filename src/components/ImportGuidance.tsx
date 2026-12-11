import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Copy,
  Download,
  FileText,
  WandSparkles,
} from "lucide-react";
import { Button, Textarea, cx } from "../ui";
import type { ImportConfig } from "../lib/importer/types";
import {
  allowedValues,
  buildImportPrompt,
  CSV_EXAMPLE,
  CSV_PLACEHOLDER,
  detectImport,
  LIST_EXAMPLE,
} from "../lib/importer/guidance";

export function ImportStart({
  onSource,
  onAI,
  onTemplate,
}: {
  onSource: () => void;
  onAI: () => void;
  onTemplate: () => void;
}) {
  return (
    <div className="grid gap-3 pt-5 md:grid-cols-3">
      {[
        {
          title: "I already have a list",
          detail: "Paste your list or upload a file, then review every task.",
          icon: ClipboardList,
          action: onSource,
        },
        {
          title: "Help me write one with AI",
          detail: "Describe your project and copy a prompt to your favorite AI.",
          icon: WandSparkles,
          action: onAI,
        },
        {
          title: "Start from a template",
          detail: "Download a CSV, fill it in, and upload it here.",
          icon: Download,
          action: onTemplate,
        },
      ].map(({ title, detail, icon: Icon, action }) => (
        <button
          key={title}
          type="button"
          onClick={action}
          className="group flex min-h-48 flex-col items-start gap-4 rounded-2xl border border-white/10 bg-white/[.025] p-5 text-left outline-none transition-colors hover:border-accent/60 hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Icon className="h-6 w-6 text-accent" />
          <span className="text-base font-semibold">{title}</span>
          <span className="text-sm leading-relaxed text-label2">{detail}</span>
          <ArrowRight className="mt-auto h-4 w-4 text-label3 group-hover:text-white" />
        </button>
      ))}
    </div>
  );
}
export function ImportSteps({ review, creating }: { review: boolean; creating: boolean }) {
  const step = creating ? 3 : review ? 2 : 1;
  return (
    <ol aria-label="Import progress" className="mb-5 flex flex-wrap gap-5">
      {["Add your list", "Review", "Create"].map((label, index) => (
        <li
          key={label}
          aria-current={step === index + 1 ? "step" : undefined}
          className={cx(
            "flex items-center gap-2 text-xs",
            step === index + 1 ? "text-white" : "text-label3",
          )}
        >
          <span
            className={cx(
              "flex h-6 w-6 items-center justify-center rounded-full font-mono",
              step === index + 1 ? "bg-accent text-white" : "bg-white/6",
            )}
          >
            {index + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}
export function SourceText({
  text,
  setText,
  config,
}: {
  text: string;
  setText: (text: string) => void;
  config: ImportConfig;
}) {
  const [detected, setDetected] = useState(""),
    input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setDetected("");
    const timer = setTimeout(() => setDetected(detectImport(text, config)), 250);
    return () => clearTimeout(timer);
  }, [text, config]);
  return (
    <>
      <div className="mb-2 flex gap-4 text-xs">
        <button
          type="button"
          className="text-accent hover:underline"
          onClick={() => {
            setText(CSV_EXAMPLE);
            input.current?.focus();
          }}
        >
          Try an example
        </button>
        {text && (
          <button
            type="button"
            className="text-label2 hover:text-white"
            onClick={() => {
              setText("");
              input.current?.focus();
            }}
          >
            Clear list
          </button>
        )}
      </div>
      <Textarea
        ref={input}
        aria-label="Import data"
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="min-h-64 font-mono text-xs"
        placeholder={CSV_PLACEHOLDER}
      />
      <p role="status" aria-live="polite" className="mt-3 min-h-5 text-xs text-label2">
        {detected ||
          (text.trim()
            ? "We couldn't find any rows. Make sure each task is on its own line, or use the AI helper."
            : "Your list stays here while you switch tabs.")}
      </p>
    </>
  );
}
export function ImportFormatGuide({
  config,
  onCopy,
}: {
  config: ImportConfig;
  onCopy: (value: string) => void;
}) {
  const columns = config.fields.map(
    (field) =>
      field.label.toLowerCase() + (field.required && !field.defaultValue ? " (required)" : ""),
  );
  return (
    <div className="space-y-3 text-xs leading-relaxed text-label2">
      <h3 className="font-semibold text-white">How to format your list</h3>
      <p>One task per row. The first row names each column.</p>
      <p>Columns we understand: {columns.join(", ")}.</p>
      {config.entity === "task" && (
        <p>
          A phase column can carry a group name. Map it to an existing field or ignore it; tasks
          have no separate phase field.
        </p>
      )}
      <p>
        Allowed values:{" "}
        {["type", "priority", "status"]
          .map((key) => {
            const field = config.fields.find((field) => field.key === key);
            return field?.options?.length
              ? `${field.label} = ${allowedValues(config, key).join(", ")}.`
              : "";
          })
          .filter(Boolean)
          .join(" ")}
      </p>
      <p>Dates: MM/DD/YYYY or YYYY-MM-DD.</p>
      <p>Plain lists work too: one task per line, with # headings to place tasks in a column.</p>
      <pre className="rounded-lg bg-[#0E0E10] p-3 font-mono text-[11px] whitespace-pre-wrap">
        {LIST_EXAMPLE}
      </pre>
      <p>A [x] means the task is already done.</p>
      <Button size="sm" variant="secondary" onClick={() => onCopy(LIST_EXAMPLE)}>
        <Copy className="h-3.5 w-3.5" />
        Copy example
      </Button>
    </div>
  );
}
export function ImportAIHelper({
  config,
  project,
  onBack,
  onPaste,
}: {
  config: ImportConfig;
  project: string;
  onBack: () => void;
  onPaste: () => void;
}) {
  const [description, setDescription] = useState(""),
    [copied, setCopied] = useState(false),
    [fallback, setFallback] = useState(""),
    [busy, setBusy] = useState(false);
  const fallbackInput = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    if (description.trim().length < 10 || busy) return;
    setBusy(true);
    const prompt = buildImportPrompt(config, description, project);
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setFallback("");
    } catch {
      setFallback(prompt);
      setCopied(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        className="flex items-center gap-2 text-xs text-label2 hover:text-white"
        onClick={onBack}
      >
        <ArrowLeft className="h-4 w-4" />
        Choose another way
      </button>
      <div>
        <label htmlFor="import-ai-description" className="mb-2 block text-sm font-medium">
          1. What do you want to build or do?
        </label>
        <Textarea
          id="import-ai-description"
          autoFocus
          rows={5}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            setCopied(false);
            setFallback("");
          }}
          placeholder="Example: A launch checklist for my website, from setup to going live"
        />
        <p className="mt-2 text-xs text-label3">
          Add at least 10 characters so the AI has something useful to work with.
        </p>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">2. Copy your ready-to-use prompt</p>
        <span
          title={
            description.trim().length < 10 ? "Describe what you want to build first." : undefined
          }
        >
          <Button
            disabled={description.trim().length < 10 || busy}
            onClick={() => {
              void copy();
            }}
          >
            <Copy className="h-4 w-4" />
            {copied ? "Copied" : "Copy prompt"}
          </Button>
        </span>
      </div>
      {fallback && (
        <div className="space-y-2">
          <p role="status" className="text-xs text-label2">
            Clipboard access is blocked. Select the prompt below and copy it manually.
          </p>
          <Textarea
            ref={fallbackInput}
            aria-label="AI prompt to copy manually"
            readOnly
            rows={7}
            className="font-mono text-xs"
            value={fallback}
            onCopy={() => setCopied(true)}
          />
          <Button
            size="sm"
            onClick={() => {
              fallbackInput.current?.focus();
              fallbackInput.current?.select();
            }}
          >
            Select all
          </Button>
        </div>
      )}
      {copied && (
        <div role="status" className="space-y-3 rounded-xl border border-accent/20 bg-accent/5 p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Check className="h-4 w-4 text-done" />
            3. Get your list, then bring it back
          </p>
          <p className="text-sm text-label2">
            Paste this into ChatGPT, Claude or any AI. When it replies with a CSV, copy it and come
            back here.
          </p>
          <Button onClick={onPaste}>
            <FileText className="h-4 w-4" />
            Back to paste
          </Button>
        </div>
      )}
    </div>
  );
}
