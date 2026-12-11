import { errorMessage } from "../lib/error-message";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { BugScreenshot } from "../data";
import { supabase } from "../lib/supabase";
import { ATTACHMENT_BUCKET } from "../lib/bug-screenshots";
import MarkdownContent from "./MarkdownContent";

export default function MarkdownFilePreview({
  file,
  onClose,
  onInsert,
}: {
  file: BugScreenshot;
  onClose: () => void;
  onInsert: (text: string) => void;
}) {
  const [raw, setRaw] = useState(false),
    [text, setText] = useState<string | null>(null),
    [error, setError] = useState(""),
    [download, setDownload] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const abort = new AbortController();
    let objectUrl = "";
    void (async () => {
      let url = file.previewUrl;
      if (!url && supabase) {
        const result = await supabase.storage
          .from(file.bucket ?? ATTACHMENT_BUCKET)
          .createSignedUrl(file.path, 120);
        if (result.error) throw result.error;
        url = result.data.signedUrl;
      }
      if (!url) throw new Error("File is unavailable.");
      const response = await fetch(url, { signal: abort.signal });
      if (!response.ok) throw new Error("Could not load file.");
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > 1048576) throw new Error(".md files max 1 MB");
      const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (abort.signal.aborted) return;
      setText(content);
      objectUrl = URL.createObjectURL(new Blob([bytes], { type: "text/plain;charset=utf-8" }));
      setDownload(objectUrl);
    })().catch((cause) => {
      if (!abort.signal.aborted)
        setError(errorMessage(cause, "Could not load file."));
    });
    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
      }
      if (event.key === "Tab") {
        const nodes = Array.from(
            panel.current?.querySelectorAll<HTMLElement>("button:not(:disabled),a[href]") ?? [],
          ),
          first = nodes[0],
          last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      previous?.focus();
    };
  }, [onClose]);
  return createPortal(
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={`Markdown preview: ${file.name}`}
        className="flex max-h-[86vh] w-[720px] max-w-full flex-col overflow-hidden rounded-[20px] border border-white/10 bg-[#1C1C1E]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-white/10 p-4">
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{file.name}</h2>
          <button
            type="button"
            aria-pressed={raw}
            onClick={() => setRaw((value) => !value)}
            className="rounded-lg bg-white/5 px-3 py-1.5 text-xs"
          >
            {raw ? "Preview" : "Raw"}
          </button>
          <button
            type="button"
            aria-label="Close Markdown preview"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-[180px] overflow-auto p-5">
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : text === null ? (
            <p role="status" className="text-sm text-label2">Loading document…</p>
          ) : raw ? (
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-[#0E0E10] p-4 font-mono text-xs leading-relaxed">
              {text}
            </pre>
          ) : (
            <MarkdownContent text={text} />
          )}
        </div>
        <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-white/10 p-4">
          {download && (
            <a
              href={download}
              download={file.name}
              className="rounded-full bg-white/10 px-4 py-2 text-sm"
            >
              Download
            </a>
          )}
          <button
            type="button"
            disabled={text === null || !!error}
            onClick={() => {
              onInsert(text!);
              onClose();
            }}
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            Insert into Remarks
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
