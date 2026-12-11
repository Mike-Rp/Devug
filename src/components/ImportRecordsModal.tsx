import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Download, FileUp, HelpCircle, Plus, Trash2 } from "lucide-react";
import { Button, Input, Modal, Popover, Select, Textarea, cx } from "../ui";
import { useStore } from "../store";
import type { ImportConfig, ImportField, ImportValues, SourceData } from "../lib/importer/types";
import { parseSource } from "../lib/importer/parse";
import { IMPORT_ACCEPT, readImportFile } from "../lib/importer/files";
import {
  ImportStart,
  ImportSteps,
  SourceText,
  ImportFormatGuide,
  ImportAIHelper,
} from "./ImportGuidance";
import { CSV_EXAMPLE, explainImportError, explainFieldError } from "../lib/importer/guidance";
import {
  autoMapping,
  csvTemplate,
  duplicateValue,
  IGNORE,
  LABEL,
  makeDrafts,
  validateValues,
  type DraftRecord,
} from "../lib/importer/normalize";

const mappingKey = (entity: string) => `devug.import.mapping.v1.${entity}`;
export default function ImportRecordsModal({
  config,
  onClose,
  onCreated,
}: {
  config: ImportConfig;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { toast, currentProject } = useStore(),
    [tab, setTab] = useState("Paste text"),
    [text, setText] = useState(""),
    [step, setStep] = useState<"start" | "ai" | "source" | "mapping" | "preview">("start"),
    [source, setSource] = useState<SourceData | null>(null),
    [mapping, setMapping] = useState<Record<string, string>>({}),
    [rows, setRows] = useState<DraftRecord[]>([]),
    [skipped, setSkipped] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [help, setHelp] = useState(false),
    [locked, setLocked] = useState(false);
  const [copyFallback, setCopyFallback] = useState("");
  const screen = useRef<HTMLDivElement>(null),
    copyBox = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!help) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setHelp(false);
        screen.current?.querySelector<HTMLElement>('button[aria-expanded="true"]')?.focus();
      }
    };
    window.addEventListener("keydown", dismiss, true);
    return () => window.removeEventListener("keydown", dismiss, true);
  }, [help]);
  useEffect(() => {
    const root = screen.current;
    const first =
      root?.querySelector<HTMLElement>(
        'textarea,input,select,[data-import-focus],[aria-label^="Map "]',
      ) ??
      root?.querySelector<HTMLElement>("[data-import-start] button") ??
      root?.querySelector<HTMLElement>("button");
    first?.focus();
  }, [step, tab]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const elements = [
        ...(screen.current
          ?.closest('[role="dialog"]')
          ?.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
          ) ?? []),
      ].filter((element) => element.getClientRects().length);
      const first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      before?.focus();
    };
  }, []);
  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast("Example copied");
      setCopyFallback("");
    } catch {
      setCopyFallback(value);
      setHelp(false);
    }
  };
  const fileInput = useRef<HTMLInputElement>(null),
    request = useRef<{ id: string; rows: { key: string; values: ImportValues }[] } | null>(null),
    busyRef = useRef(false),
    mounted = useRef(true);
  const selected = rows.filter((row) => row.selected && !Object.keys(row.errors).length),
    invalid = rows.filter((row) => Object.keys(row.errors).length || row.failure).length;
  const close = () => {
    if (!busy) {
      mounted.current = false;
      onClose();
    }
  };
  const read = (data: SourceData, example = false) => {
    if (data.rows.length > 10000)
      throw new Error("Too many source rows. Import up to 100 records at a time.");
    let next = autoMapping(data, config);
    try {
      const saved = JSON.parse(localStorage.getItem(mappingKey(config.entity)) ?? "null");
      if (saved && typeof saved === "object")
        for (const header of data.headers) {
          const target = saved[header];
          if (
            target === IGNORE ||
            (target === LABEL && config.labelField) ||
            config.fields.some((field) => field.key === target)
          )
            next[header] = target;
        }
    } catch {}
    setSource(data);
    setMapping(next);
    setError("");
    if (data.hasHeaders && !example) setStep("mapping");
    else preview(data, next);
  };
  const preview = (data = source, map = mapping) => {
    if (!data) return;
    try {
      if (
        !config.fields
          .filter((field) => field.required && !field.defaultValue)
          .every((field) => Object.values(map).includes(field.key))
      )
        throw new Error("Map all required fields before previewing.");
      const result = makeDrafts(data, map, config);
      setRows(result.rows);
      setSkipped(result.skipped);
      setStep("preview");
      setError("");
      try {
        localStorage.setItem(mappingKey(config.entity), JSON.stringify(map));
      } catch {}
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not preview these records.");
    }
  };
  const load = async (file?: File) => {
    if (!file || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const data = await readImportFile(file, config);
      if (mounted.current) read(data);
    } catch (cause) {
      if (mounted.current)
        setError(cause instanceof Error ? cause.message : "Could not read this file.");
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const patch = (key: string, field: string, value: string) =>
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const checked = validateValues({ ...row.values, [field]: value }, config),
          duplicate = config.existing.some(
            (existing) =>
              duplicateValue(existing, config) === duplicateValue(checked.values, config),
          );
        return {
          ...row,
          ...checked,
          duplicate,
          failure: undefined,
          selected: duplicate
            ? false
            : Object.keys(row.errors).length && !Object.keys(checked.errors).length
              ? true
              : row.selected,
        };
      }),
    );
  const fixAll = (field: string, bad: string, value: string) =>
    setRows((current) =>
      current.map((row) =>
        row.values[field] === bad
          ? {
              ...row,
              ...validateValues({ ...row.values, [field]: value }, config),
              failure: undefined,
              selected: !row.duplicate,
            }
          : row,
      ),
    );
  const create = async () => {
    if (busyRef.current || !config.canCreate || (!selected.length && !request.current)) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const attempt = request.current ?? {
      id: crypto.randomUUID(),
      rows: selected.map((row) => ({ key: row.key, values: row.values })),
    };
    request.current = attempt;
    try {
      const result = await config.createBatch(attempt.rows, attempt.id),
        created = new Set(result.created.map((row) => row.key)),
        failures = new Map(result.failed.map((row) => [row.key, row.reason]));
      request.current = null;
      setLocked(false);
      const next = rows
        .filter((row) => !created.has(row.key))
        .map((row) => ({
          ...row,
          selected: failures.has(row.key) ? false : row.selected,
          failure: failures.get(row.key) ?? row.failure,
        }));
      setRows(next);
      if (result.created.length) {
        onCreated();
        const deadline = Date.now() + 30000;
        toast(
          `Created ${result.created.length} ${result.created.length === 1 ? "record" : "records"}`,
          "success",
          {
            duration: 30000,
            action: {
              label: "Undo",
              run: async () => {
                if (Date.now() > deadline) throw new Error("Undo expired after 30 seconds.");
                await config.undo(result.importId);
                toast("Import undone", "info");
              },
            },
          },
        );
      }
      if (!next.length) {
        mounted.current = false;
        onClose();
      }
    } catch (cause) {
      setLocked(true);
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not import. Retry safely with the same import ID.",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const template = () => {
    const url = URL.createObjectURL(
        new Blob([csvTemplate(config)], { type: "text/csv;charset=utf-8" }),
      ),
      link = document.createElement("a");
    link.href = url;
    link.download = `${config.entity}-import-template.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const badValues = [
    ...new Map(
      rows.flatMap((row) =>
        config.fields
          .filter(
            (field) =>
              ["enum", "relation"].includes(field.type) &&
              row.errors[field.key] &&
              row.values[field.key],
          )
          .map(
            (field) =>
              [
                `${field.key}:${row.values[field.key]}`,
                { field, bad: row.values[field.key] },
              ] as const,
          ),
      ),
    ).values(),
  ];
  return (
    <Modal
      open
      title={`Import ${config.label}`}
      onClose={close}
      width={1180}
      maxHeight="86vh"
      height="86vh"
      onFilesDrop={(files) => {
        if (busy) return;
        if (step === "preview" || step === "mapping") {
          setError(
            "You are reviewing an import. Go back to Add your list before uploading a different file.",
          );
          return;
        }
        setStep("source");
        setTab("Upload file");
        void load(files[0]);
      }}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <span className="mr-auto text-xs text-label2">
            {step === "preview"
              ? `${selected.length} selected · ${skipped + rows.filter((row) => !row.selected).length} skipped · ${invalid} invalid`
              : step === "mapping"
                ? "Map source columns to existing fields."
                : "Preview and review before creating."}
          </span>
          {(step === "mapping" || step === "preview") && (
            <Button
              variant="ghost"
              disabled={busy || locked}
              onClick={() => {
                setStep(step === "preview" && source?.hasHeaders ? "mapping" : "source");
                setError("");
              }}
            >
              Back
            </Button>
          )}
          <Button variant="ghost" disabled={busy} onClick={close}>
            Cancel
          </Button>
          {step === "source" ? (
            <span
              title={
                !text.trim() || tab === "Upload file"
                  ? "Paste or upload something first."
                  : undefined
              }
              tabIndex={!text.trim() ? 0 : undefined}
            >
              <Button
                variant="primary"
                disabled={busy || !text.trim() || tab === "Upload file"}
                onClick={() => {
                  try {
                    read(parseSource(text, config), text === CSV_EXAMPLE);
                  } catch (cause) {
                    setError((cause as Error).message);
                  }
                }}
              >
                Parse
              </Button>
            </span>
          ) : step === "mapping" ? (
            <Button variant="primary" disabled={busy} onClick={() => preview()}>
              Preview
            </Button>
          ) : step === "preview" ? (
            <Button
              variant="primary"
              className="!shadow-none"
              disabled={busy || !config.canCreate || (!selected.length && !locked)}
              onClick={() => void create()}
            >
              {busy
                ? "Creating…"
                : locked
                  ? "Retry import"
                  : `Create ${selected.length} ${selected.length === 1 ? "record" : "records"}`}
            </Button>
          ) : null}
        </div>
      }
    >
      <div ref={screen}>
        <p className="mb-5 text-sm text-label2">
          Add many tasks at once instead of creating them one by one.
        </p>
        {["source", "mapping", "preview"].includes(step) && (
          <ImportSteps review={step !== "source"} creating={step === "preview" && busy} />
        )}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {step === "source" && (
            <>
              <button
                type="button"
                className="text-xs text-label2 hover:text-white"
                onClick={() => {
                  setStep("start");
                  setError("");
                }}
              >
                Choose another way
              </button>
              <button
                type="button"
                className="text-xs text-accent"
                onClick={() => {
                  setStep("ai");
                  setError("");
                }}
              >
                Use the AI helper
              </button>
            </>
          )}
          <div className="relative">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-xs text-label2"
              aria-expanded={help}
              onClick={() => setHelp((value) => !value)}
            >
              <HelpCircle className="h-4 w-4" />
              {step === "start" ? "See the format" : "Import format"}
            </button>
            <Popover
              open={help}
              onClose={() => setHelp(false)}
              align="left"
              className="thin-scroll max-h-[60vh] w-[min(400px,80vw)] overflow-y-auto p-4"
            >
              <ImportFormatGuide
                config={config}
                onCopy={(value) => {
                  void copyText(value);
                }}
              />
            </Popover>
          </div>
          <button
            type="button"
            onClick={template}
            className="ml-auto inline-flex items-center gap-1.5 text-xs text-accent"
          >
            <Download className="h-3.5 w-3.5" />
            Download template
          </button>
        </div>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm text-danger"
          >
            {explainImportError(error)}
          </p>
        )}
        {!config.canCreate && (
          <p role="alert" className="mb-3 text-danger">
            You no longer have permission to create records here.
          </p>
        )}
        {copyFallback && (
          <div className="mb-4 space-y-2">
            <p role="status" className="text-xs text-label2">
              Clipboard access is blocked. Select the example and copy it manually.
            </p>
            <Textarea
              ref={copyBox}
              aria-label="Example to copy manually"
              value={copyFallback}
              readOnly
              className="font-mono text-xs"
            />
            <Button
              size="sm"
              onClick={() => {
                copyBox.current?.focus();
                copyBox.current?.select();
              }}
            >
              Select all
            </Button>
          </div>
        )}
        {step === "start" && (
          <div data-import-start>
            <ImportStart
              onSource={() => {
                setStep("source");
                setTab("Paste text");
              }}
              onAI={() => setStep("ai")}
              onTemplate={() => {
                template();
                toast("Template downloaded. Fill it in, then upload it here.", "info");
                setStep("source");
                setTab("Upload file");
              }}
            />
          </div>
        )}
        {step === "ai" && (
          <ImportAIHelper
            config={config}
            project={currentProject?.name ?? ""}
            onBack={() => setStep("start")}
            onPaste={() => {
              setStep("source");
              setTab("Paste text");
            }}
          />
        )}
        {step === "source" && (
          <>
            <div role="tablist" aria-label="Import source" className="mb-4 flex gap-1">
              {["Paste text", "Upload file"].map((value) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  key={value}
                  onClick={() => {
                    setTab(value);
                    setError("");
                  }}
                  onKeyDown={(event) => {
                    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                      event.preventDefault();
                      const next =
                        event.key === "Home"
                          ? "Paste text"
                          : event.key === "End"
                            ? "Upload file"
                            : tab === "Paste text"
                              ? "Upload file"
                              : "Paste text";
                      setTab(next);
                    }
                  }}
                  className={cx(
                    "rounded-lg px-3 py-2 text-sm",
                    tab === value ? "bg-white/10" : "text-label2",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
            <p className="mb-3 text-xs text-label2">
              Paste a list, a table, CSV, TSV or a JSON array. Excel files use the first sheet.
            </p>
            {tab === "Paste text" ? (
              <SourceText text={text} setText={setText} config={config} />
            ) : (
              <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/15 p-6">
                <FileUp className="h-8 w-8 text-label3" />
                <Button
                  data-import-focus
                  variant="secondary"
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                >
                  {busy ? "Reading…" : "Choose file"}
                </Button>
                <p className="text-center text-xs text-label2">
                  Click or drop · CSV, TSV, TXT, MD, JSON, XLSX · max 2 MB
                </p>
                <input
                  ref={fileInput}
                  type="file"
                  accept={IMPORT_ACCEPT}
                  className="hidden"
                  onChange={(event) => {
                    void load(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </div>
            )}
          </>
        )}
        {step === "mapping" && source && (
          <>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm text-label2">
                {source.format} · {source.rows.length} source rows
              </p>
              <button
                type="button"
                className="text-xs text-accent"
                onClick={() => {
                  setMapping(autoMapping(source, config));
                  try {
                    localStorage.removeItem(mappingKey(config.entity));
                  } catch {}
                }}
              >
                Reset mapping
              </button>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-label2">
                <tr>
                  <th className="pb-3">Source column</th>
                  <th className="pb-3">Field</th>
                </tr>
              </thead>
              <tbody>
                {source.headers.map((header) => (
                  <tr key={header} className="border-t border-white/8">
                    <td className="max-w-40 break-words py-3 pr-4">
                      <span>{header}</span>
                      <span className="mt-1 block max-w-64 truncate text-xs text-label3">
                        {source.rows[0]?.[header]}
                      </span>
                      {autoMapping(source, config)[header] === IGNORE && (
                        <p className="mt-2 max-w-80 text-xs text-bug">
                          We didn't recognize the column '{header}'. Map it to a field in this step
                          or ignore it.
                        </p>
                      )}
                    </td>
                    <td className="py-2">
                      <Select
                        label={`Map ${header}`}
                        value={mapping[header] ?? IGNORE}
                        options={[
                          IGNORE,
                          ...config.fields.map((field) => field.key),
                          ...(config.labelField ? [LABEL] : []),
                        ]}
                        render={(key) =>
                          key === IGNORE
                            ? "Ignore this column"
                            : key === LABEL
                              ? "Create as label"
                              : (config.fields.find((field) => field.key === key)?.label ?? key)
                        }
                        onChange={(value) =>
                          setMapping((current) => ({ ...current, [header]: value }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-label3">
              {config.labelField
                ? "Labels are saved in the configured tags field."
                : "This entity has no label/tag field. Map group headings to an existing field."}{" "}
              Multiple long-text columns are combined; for other fields, the last non-empty mapped
              value wins.
            </p>
          </>
        )}
        {step === "preview" && (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <p className="mr-auto text-sm text-label2">
                Review {rows.length} drafts. Duplicate warnings are deselected by default.
              </p>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || locked || rows.length >= config.maxRows}
                onClick={() =>
                  setRows((current) => [
                    ...current,
                    {
                      key: crypto.randomUUID(),
                      ...validateValues({}, config),
                      selected: false,
                      duplicate: false,
                    },
                  ])
                }
              >
                <Plus className="h-4 w-4" />
                Add row
              </Button>
            </div>
            {badValues.length > 0 && (
              <div className="mb-4 space-y-2 rounded-xl bg-white/5 p-3">
                {badValues.map(({ field, bad }) => (
                  <div key={`${field.key}:${bad}`} className="flex flex-wrap items-center gap-2">
                    <span className="min-w-40 flex-1 truncate text-xs text-danger" title={bad}>
                      Fix all {field.label}: {bad}
                    </span>
                    <div className="w-56">
                      <Select
                        label={`Fix all ${field.label}: ${bad}`}
                        disabled={busy || locked}
                        value="__choose"
                        options={[
                          "__choose",
                          ...(!field.required ? [""] : []),
                          ...(field.options?.map((option) => option.value) ?? []),
                        ]}
                        render={(value) =>
                          value === "__choose"
                            ? "Choose replacement…"
                            : value === ""
                              ? "Unassigned"
                              : (field.options?.find((option) => option.value === value)?.label ??
                                value)
                        }
                        onChange={(value) => {
                          if (value !== "__choose") fixAll(field.key, bad, value);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <fieldset disabled={busy || locked}>
              <div className="overflow-x-auto rounded-xl border border-white/8">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 text-label2">
                    <tr>
                      <th className="p-2">
                        <input
                          aria-label="Select all valid rows"
                          type="checkbox"
                          checked={
                            rows.some((row) => !Object.keys(row.errors).length) &&
                            rows
                              .filter((row) => !Object.keys(row.errors).length)
                              .every((row) => row.selected)
                          }
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setRows((current) =>
                              current.map((row) => ({
                                ...row,
                                selected: checked && !Object.keys(row.errors).length,
                              })),
                            );
                          }}
                        />
                      </th>
                      <th className="p-2">Check</th>
                      {config.fields.map((field) => (
                        <th className="p-2 font-medium" key={field.key}>
                          {field.label}
                          {field.required ? " *" : ""}
                        </th>
                      ))}
                      <th className="p-2">
                        <span className="sr-only">Delete</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={row.key} className="border-t border-white/8 align-top">
                        <td className="p-2 pt-4">
                          <input
                            aria-label={`Select row ${index + 1}`}
                            type="checkbox"
                            disabled={!!Object.keys(row.errors).length}
                            checked={row.selected}
                            onChange={(event) => {
                              const selected = event.target.checked;
                              setRows((current) =>
                                current.map((item) =>
                                  item.key === row.key ? { ...item, selected } : item,
                                ),
                              );
                            }}
                          />
                        </td>
                        <td className="p-2 pt-4">
                          <span
                            title={
                              row.failure ||
                              Object.entries(row.errors)
                                .map(([key, error]) =>
                                  explainFieldError(
                                    config.fields.find((field) => field.key === key)!,
                                    row.values[key] ?? "",
                                    error,
                                    index + 1,
                                  ),
                                )
                                .join("\n") ||
                              (row.duplicate
                                ? "Likely duplicate of an existing record."
                                : "Valid row")
                            }
                            className={cx(
                              "inline-flex items-center gap-1 whitespace-nowrap",
                              row.failure || Object.keys(row.errors).length
                                ? "text-danger"
                                : row.duplicate
                                  ? "text-bug"
                                  : "text-done",
                            )}
                          >
                            {row.failure || Object.keys(row.errors).length || row.duplicate ? (
                              <AlertTriangle className="h-4 w-4" />
                            ) : (
                              <Check className="h-4 w-4" />
                            )}
                            {row.failure
                              ? "Failed"
                              : Object.keys(row.errors).length
                                ? "Error"
                                : row.duplicate
                                  ? "Duplicate"
                                  : "Valid"}
                          </span>
                          {row.failure && <p className="mt-2 w-40 text-danger">{row.failure}</p>}
                        </td>
                        {config.fields.map((field) => (
                          <td className="min-w-36 p-2" key={field.key}>
                            <FieldEditor
                              field={field}
                              value={row.values[field.key] ?? ""}
                              error={
                                row.errors[field.key]
                                  ? explainFieldError(
                                      field,
                                      row.values[field.key] ?? "",
                                      row.errors[field.key],
                                      index + 1,
                                    )
                                  : undefined
                              }
                              onChange={(value) => patch(row.key, field.key, value)}
                              label={`Row ${index + 1} ${field.label}`}
                            />
                          </td>
                        ))}
                        <td className="p-2">
                          <button
                            type="button"
                            aria-label={`Delete row ${index + 1}`}
                            className="rounded p-2 text-label2 hover:bg-danger/10 hover:text-danger"
                            onClick={() =>
                              setRows((current) => current.filter((item) => item.key !== row.key))
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
          </>
        )}
      </div>
    </Modal>
  );
}
function FieldEditor({
  field,
  value,
  error,
  onChange,
  label,
}: {
  field: ImportField;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div title={error} className={cx(error && "rounded-lg ring-1 ring-danger/60")}>
      {field.type === "enum" || field.type === "relation" || field.type === "boolean" ? (
        <Select
          size="sm"
          label={label}
          value={value}
          options={[
            ...(!field.required ? [""] : []),
            ...(field.type === "boolean"
              ? ["true", "false"]
              : (field.options?.map((option) => option.value) ?? [])),
            ...(error && value ? [value] : []),
          ]}
          render={(value) =>
            value === ""
              ? "Unassigned"
              : (field.options?.find((option) => option.value === value)?.label ?? value)
          }
          onChange={onChange}
        />
      ) : field.type === "longtext" ? (
        <Textarea
          aria-label={label}
          rows={2}
          className="min-h-16 min-w-56 !text-xs"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          aria-label={label}
          className={cx("!h-9 !text-xs", field.type === "text" && "min-w-56")}
          value={value}
          placeholder={field.type === "date" ? "YYYY-MM-DD" : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error && <p className="mt-1 max-w-56 text-[10px] text-danger">{error}</p>}
    </div>
  );
}
