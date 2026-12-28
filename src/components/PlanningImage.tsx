import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ME } from "../data";
import { clipboardScreenshots, SCREENSHOT_BUCKET } from "../lib/bug-screenshots";
import { planningImagePath } from "../lib/planning";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";
import { ImageIcon } from "lucide-react";
import { createContext, useContext } from "react";

export const CompactPlanning = createContext(false);
import { Modal } from "../ui";

export async function uploadPlanningImage(
  file: File,
  project: string,
  live: boolean,
  previews: string[],
  active: () => boolean,
) {
  const path = planningImagePath(project, ME, crypto.randomUUID(), file);
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap)
    throw new Error("Couldn't read the image. Copy it again or try a different screenshot.");
  bitmap.close();
  if (!active()) return;
  if (!live) {
    const url = URL.createObjectURL(file);
    previews.push(url);
    return url;
  }
  if (!supabase) throw new Error("Image storage is unavailable. Try again later.");
  const bucket = supabase.storage.from(SCREENSHOT_BUCKET);
  const { error } = await bucket.upload(path, file, { contentType: file.type });
  if (error) throw new Error("Image upload failed. Check your connection and paste again.");
  if (!active()) {
    await bucket.remove([path]);
    return;
  }
  return path;
}
export function usePlanningPaste(project: string, insert: (paths: string[]) => void) {
  const { isOwner, live, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const upload = useRef<(files: File[]) => void>(() => {});
  const latest = useRef(insert);
  const previewUrls = useRef<string[]>([]);
  // An upload can finish after the owner has moved or edited other cards.
  useLayoutEffect(() => {
    latest.current = insert;
  });
  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    let uploading = false;
    const previews = previewUrls.current;
    function paste(event: ClipboardEvent) {
      if (
        event.defaultPrevented ||
        !event.clipboardData ||
        document.querySelector('[role="dialog"],dialog[open]')
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest("input,textarea,[contenteditable=true]") &&
        !event.target.closest("[data-planning]")
      )
        return;
      const images = clipboardScreenshots(event.clipboardData);
      if (!images.length) return;
      event.preventDefault();
      upload.current(images);
    }
    upload.current = (images) => {
      if (!images.length || !active) return;
      if (uploading) {
        toast("Wait for the current image to finish, then paste again.", "info");
        return;
      }
      uploading = true;
      setBusy(true);
      void (async () => {
        const paths: string[] = [];
        try {
          for (const image of images) {
            if (!active) break;
            const path = await uploadPlanningImage(image, project, live, previews, () => active);
            if (path) paths.push(path);
          }
        } catch (error) {
          if (active)
            toast(
              error instanceof Error ? error.message : "Couldn't paste this image. Try again.",
              "warn",
            );
        } finally {
          uploading = false;
          if (active) {
            setBusy(false);
            if (paths.length) latest.current(paths);
          } else if (live && paths.length) {
            await supabase?.storage
              .from(SCREENSHOT_BUCKET)
              .remove(paths)
              .catch(() => {});
          }
        }
      })();
    };
    document.addEventListener("paste", paste);
    return () => {
      active = false;
      document.removeEventListener("paste", paste);
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [isOwner, live, project, toast]);
  return { busy, previewUrls, upload };
}

export function PlanningImage({
  path,
  caption,
  thumbnail = false,
}: {
  path: string;
  caption: string;
  thumbnail?: boolean;
}) {
  const compact = useContext(CompactPlanning);
  const [open, setOpen] = useState(false);
  if (!compact)
    return <LoadedImage key={path} path={path} caption={caption} thumbnail={thumbnail} />;
  if (thumbnail) return <ImageIcon size={18} aria-label="Image" />;
  return (
    <>
      <button
        className="nodrag nopan mb-2 flex h-36 w-full items-center justify-center gap-2 rounded-lg bg-white/5 text-sm text-accent"
        onClick={() => setOpen(true)}
      >
        <ImageIcon size={18} />
        View image
      </button>
      {open && (
        <Modal open title="Image preview" width={1100} onClose={() => setOpen(false)}>
          <LoadedImage key={path} path={path} caption={caption} previewOnly />
        </Modal>
      )}
    </>
  );
}

// On phones, mount the downloader only inside the open preview. Closing it
// releases the blob URL even when the card stays on the canvas.
function LoadedImage({
  path,
  caption,
  thumbnail,
  previewOnly,
}: {
  path: string;
  caption: string;
  thumbnail?: boolean;
  previewOnly?: boolean;
}) {
  const { live, project } = useStore();
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setFailed(false);
    setUrl("");
    async function load() {
      if (!live && path.startsWith("blob:")) {
        setUrl(path);
        return;
      }
      if (!supabase || path.split("/")[0] !== project || path.split("/")[2] !== "planning")
        throw new Error();
      const { data, error } = await supabase.storage.from(SCREENSHOT_BUCKET).download(path);
      if (error || !data) throw new Error();
      if (active) {
        objectUrl = URL.createObjectURL(data);
        setUrl(objectUrl);
      }
    }
    void load().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [live, project, path, retry]);
  if (thumbnail)
    return url ? (
      <img src={url} alt="" draggable={false} className="size-full object-cover" />
    ) : (
      <span className="text-xs">Image</span>
    );
  if (failed)
    return (
      <button
        className="nodrag mb-2 h-36 w-full text-xs text-accent"
        onClick={() => setRetry((n) => n + 1)}
      >
        Image unavailable. Retry
      </button>
    );
  if (!url)
    return (
      <p role="status" className="mb-2 grid h-36 place-items-center text-xs text-label2">
        Loading image...
      </p>
    );
  if (previewOnly)
    return (
      <img
        src={url}
        alt={caption || "Planning image"}
        decoding="async"
        onError={() => setFailed(true)}
        className="mx-auto max-h-[75dvh] max-w-full object-contain"
      />
    );
  return (
    <>
      <button
        className="nodrag nopan mb-2 block w-full cursor-zoom-in"
        aria-label="Preview image"
        onClick={() => setOpen(true)}
      >
        <img
          src={url}
          draggable={false}
          alt={caption || "Pasted image"}
          onError={() => setFailed(true)}
          className="h-36 w-full rounded-lg object-contain"
        />
      </button>
      {open && (
        <Modal open onClose={() => setOpen(false)} title="Image preview" width={1100}>
          <img
            src={url}
            alt={caption || "Pasted image"}
            className="mx-auto max-h-[75dvh] max-w-full object-contain"
          />
        </Modal>
      )}
    </>
  );
}
