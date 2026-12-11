import { readSheet } from "read-excel-file/browser";
self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    const rows = await readSheet(event.data, 1, { worker: false });
    if (rows.length > 10001) throw new Error("The worksheet is too large.");
    self.postMessage({ rows });
  } catch {
    self.postMessage({
      error:
        "Could not read this Excel workbook. Use a valid .xlsx file with headers on the first sheet.",
    });
  }
};
