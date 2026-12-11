import type { ImportConfig } from "./types";
import { parseSource, tabular } from "./parse";
export const IMPORT_ACCEPT = ".csv,.tsv,.txt,.md,.json,.xlsx";
/** Check the ZIP directory before an XLSX parser allocates expanded worksheet data. */
export function checkWorkbook(bytes: ArrayBuffer) {
  const view = new DataView(bytes);
  let end = -1;
  for (let offset = view.byteLength - 22; offset >= Math.max(0, view.byteLength - 65557); offset--)
    if (view.getUint32(offset, true) === 0x06054b50) {
      end = offset;
      break;
    }
  if (end < 0) throw new Error("Use a valid .xlsx workbook.");
  const entries = view.getUint16(end + 10, true),
    start = view.getUint32(end + 16, true);
  let offset = start,
    total = 0;
  if (entries > 1000 || start >= view.byteLength)
    throw new Error("This workbook is too large to import.");
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > view.byteLength || view.getUint32(offset, true) !== 0x02014b50)
      throw new Error("Invalid workbook archive.");
    const size = view.getUint32(offset + 24, true),
      name = view.getUint16(offset + 28, true),
      extra = view.getUint16(offset + 30, true),
      comment = view.getUint16(offset + 32, true);
    total += size;
    if (size > 10485760 || total > 20971520)
      throw new Error("Expanded workbook is too large (max 20 MB).");
    offset += 46 + name + extra + comment;
  }
}
export async function readImportFile(file: File, config: Pick<ImportConfig, "list" | "fields">) {
  if (file.size > 2097152) throw new Error("File too large (max 2 MB).");
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["csv", "tsv", "txt", "md", "json", "xlsx"].includes(extension))
    throw new Error("Use .csv, .tsv, .txt, .md, .json or .xlsx.");
  const bytes = await file.arrayBuffer();
  if (extension === "xlsx") {
    checkWorkbook(bytes);
    const rows = await new Promise<unknown[][]>((resolve, reject) => {
      const worker = new Worker(new URL("./excel.worker.ts", import.meta.url), { type: "module" }),
        timer = setTimeout(() => {
          worker.terminate();
          reject(new Error("Workbook took too long to read. Try a smaller file."));
        }, 8000);
      worker.onmessage = (event) => {
        clearTimeout(timer);
        worker.terminate();
        event.data.error ? reject(new Error(event.data.error)) : resolve(event.data.rows);
      };
      worker.onerror = () => {
        clearTimeout(timer);
        worker.terminate();
        reject(new Error("Could not open the workbook."));
      };
      worker.postMessage(bytes, [bytes]);
    });
    return tabular(rows, "Excel · first sheet");
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Use a UTF-8 text file or an .xlsx workbook.");
  }
  if (text.includes("\u0000")) throw new Error("This file is not plain text.");
  return parseSource(text, config, extension);
}
