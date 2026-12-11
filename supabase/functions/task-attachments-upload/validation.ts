export function validateAttachmentContent(name: string, type: string, bytes: Uint8Array) {
  const extension = name.split(".").pop()?.toLowerCase();
  const hex = (count: number) =>
    Array.from(bytes.slice(0, count), (value) => value.toString(16).padStart(2, "0")).join("");
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (extension === "md") {
    if (bytes.length > 1048576) throw new Error(".md files max 1 MB");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Error("The .md file must contain valid UTF-8 text.");
    }
    if (
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text) ||
      /^(%PDF-|PK\x03\x04|MZ|GIF8|RIFF|\x7fELF)/.test(text)
    )
      throw new Error("Invalid .md file content.");
    return { kind: "markdown" as const, mime: "text/markdown", extension: "md" };
  }
  if (!["png", "jpg", "jpeg", "webp"].includes(extension ?? ""))
    throw new Error("Only PNG, JPG, WebP or .md files");
  if (bytes.length > 5242880) throw new Error("Images max 5 MB");
  const png =
    extension === "png" &&
    type === "image/png" &&
    bytes.length >= 24 &&
    hex(8) === "89504e470d0a1a0a" &&
    ascii(12, 16) === "IHDR";
  const jpeg =
    (extension === "jpg" || extension === "jpeg") &&
    type === "image/jpeg" &&
    bytes.length >= 4 &&
    hex(3) === "ffd8ff" &&
    bytes[bytes.length - 2] === 255 &&
    bytes[bytes.length - 1] === 217;
  const webp =
    extension === "webp" &&
    type === "image/webp" &&
    bytes.length >= 16 &&
    ascii(0, 4) === "RIFF" &&
    ascii(8, 12) === "WEBP" &&
    ["VP8 ", "VP8L", "VP8X"].includes(ascii(12, 16));
  if (!png && !jpeg && !webp) throw new Error("The file content does not match its extension.");
  return {
    kind: "image" as const,
    mime: png ? "image/png" : jpeg ? "image/jpeg" : "image/webp",
    extension: png ? "png" : jpeg ? "jpg" : "webp",
  };
}
