import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { validateAttachmentContent } from "./validation.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return reply(405, { message: "Method not allowed." });
  const jwt = request.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!jwt) return reply(401, { message: "Sign in to attach files." });
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(jwt);
  if (authError || !user) return reply(401, { message: "Sign in to attach files." });
  let fileId: string | undefined;
  try {
    // Bound the request before multipart parsing, including requests with no Content-Length.
    const reader = request.body?.getReader();
    if (!reader) throw new Error("No file attached.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > 6 * 1024 * 1024) {
        await reader.cancel();
        return reply(413, { message: "Images max 5 MB" });
      }
      chunks.push(value);
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.length;
    }
    const form = await new Request("https://upload.invalid", {
      method: "POST",
      headers: { "Content-Type": request.headers.get("Content-Type") ?? "" },
      body,
    }).formData();
    const file = form.get("file"),
      project = form.get("project"),
      task = form.get("task");
    if (!(file instanceof File) || typeof project !== "string" || typeof task !== "string")
      throw new Error("No file attached.");
    const name = file.name
      .split(/[\\/]/)
      .pop()!
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .slice(0, 255);
    const bytes = new Uint8Array(await file.arrayBuffer()),
      validated = validateAttachmentContent(name, file.type, bytes);
    fileId = crypto.randomUUID();
    const { data: path, error: reservationError } = await admin.rpc("reserve_devug_attachment", {
      p_actor: user.id,
      p_id: fileId,
      p_project: project,
      p_task: task,
      p_name: name,
      p_kind: validated.kind,
      p_size: bytes.length,
      p_mime: validated.mime,
    });
    if (reservationError) throw reservationError;
    const { error: uploadError } = await admin.storage
      .from("task-attachments")
      .upload(path, bytes, { contentType: validated.mime, upsert: false });
    if (uploadError) throw uploadError;
    return reply(200, {
      attachment: {
        id: fileId,
        path,
        name,
        size: bytes.length,
        kind: validated.kind,
        bucket: "task-attachments",
      },
    });
  } catch (cause) {
    const message =
      cause && typeof cause === "object" && "message" in cause ? String(cause.message) : "";
    if (/access denied|does not exist/i.test(message))
      return reply(403, { message: "Project access denied." });
    if (/max|Only PNG|file content|UTF-8|No file/i.test(message)) return reply(400, { message });
    console.error(
      "Attachment upload failed",
      cause && typeof cause === "object" && "code" in cause ? cause.code : "upload_error",
    );
    return reply(500, { message: "Could not upload attachment. Please try again." });
  } finally {
    if (fileId) await admin.rpc("cancel_devug_attachment", { p_id: fileId });
  }
});
