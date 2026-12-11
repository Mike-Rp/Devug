import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
const load = async (path, jsx = false) => {
  let { outputText } = ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  if (jsx)
    for (const name of ["react/jsx-runtime", "react-markdown", "remark-gfm"])
      outputText = outputText
        .replaceAll(`"${name}"`, JSON.stringify(import.meta.resolve(name)))
        .replaceAll(`'${name}'`, JSON.stringify(import.meta.resolve(name)));
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
};
const { validateAttachmentContent } = await load(
  "../supabase/functions/task-attachments-upload/validation.ts",
);
const { default: MarkdownContent } = await load("../src/components/MarkdownContent.tsx", true);
test("the upload server checks image signatures and rejects binary or invalid UTF-8 renamed to .md", () => {
  assert.equal(
    validateAttachmentContent(
      "notes.MD",
      "application/octet-stream",
      new TextEncoder().encode("# Notes\n- [ ] Task"),
    ).kind,
    "markdown",
  );
  for (const bytes of [
    new Uint8Array([255, 254, 0]),
    new Uint8Array([65, 0, 66]),
    new TextEncoder().encode("%PDF-1.4"),
    new TextEncoder().encode("PK\x03\x04zip"),
  ])
    assert.throws(
      () => validateAttachmentContent("notes.md", "text/markdown", bytes),
      /UTF-8|content/,
    );
  assert.throws(
    () => validateAttachmentContent("fake.png", "image/png", new TextEncoder().encode("fake")),
    /content/,
  );
  assert.throws(
    () => validateAttachmentContent("note.md", "text/markdown", new Uint8Array(1048577)),
    /1 MB/,
  );
  assert.throws(
    () => validateAttachmentContent("large.png", "image/png", new Uint8Array(5242881)),
    /5 MB/,
  );
  assert.throws(
    () => validateAttachmentContent("script.svg", "image/svg+xml", new Uint8Array()),
    /Only PNG/,
  );
});
test("remarks and file previews render Markdown with HTML disabled and safe external links", () => {
  const html = renderToStaticMarkup(
    createElement(MarkdownContent, {
      text: '# Notes\n\n- [x] Done\n\n```js\nconst n = 1\n```\n\n[Docs](https://example.com)\n\n<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[bad](javascript:alert%281%29)',
    }),
  );
  assert.match(html, /<h1>Notes<\/h1>/);
  assert.match(html, /<pre><code/);
  assert.match(html, /type="checkbox"/);
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /<script|<img|onerror=|href="javascript:/);
});

test("the actual upload handler authenticates first and sends only validated bytes to Storage", async () => {
  const calls = [];
  let handler;
  globalThis.Deno = {
    env: { get: () => "unit-test-config" },
    serve: (fn) => {
      handler = fn;
    },
  };
  globalThis.attachmentTestClient = () => ({
    auth: {
      getUser: async (token) => ({
        data: { user: token === "valid" ? { id: "member" } : null },
        error: null,
      }),
    },
    rpc: async (name, args) => {
      calls.push({ name, args });
      return {
        data: name === "reserve_devug_attachment" ? "web/DVG-1/validated.md" : null,
        error: null,
      };
    },
    storage: {
      from: () => ({
        upload: async (path, bytes, options) => {
          calls.push({ path, text: new TextDecoder().decode(bytes), options });
          return { error: null };
        },
      }),
    },
  });
  let source = await readFile(
    new URL("../supabase/functions/task-attachments-upload/index.ts", import.meta.url),
    "utf8",
  );
  source = source
    .replace(
      /import \{ createClient \} from ["'][^"']+["'];?/,
      "const createClient=globalThis.attachmentTestClient",
    )
    .replace(
      /import \{ validateAttachmentContent \} from ["']\.\/validation\.ts["'];?/,
      "const validateAttachmentContent=globalThis.attachmentTestValidator",
    );
  globalThis.attachmentTestValidator = validateAttachmentContent;
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  try {
    await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
    assert.equal((await handler(new Request("https://unit.test", { method: "POST" }))).status, 401);
    const send = (name, content, token = "valid") => {
      const body = new FormData();
      body.append("file", new File([content], name, { type: "text/markdown" }));
      body.append("project", "web");
      body.append("task", "DVG-1");
      return handler(
        new Request("https://unit.test", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body,
        }),
      );
    };
    assert.equal((await send("notes.md", "# Notes", "wrong")).status, 401);
    assert.equal((await send("notes.md", new Uint8Array([0, 255, 0]))).status, 400);
    assert.equal(
      calls.length,
      0,
      "untrusted or invalid files never reserve a path or reach storage",
    );
    assert.equal((await send("notes.md", "# Notes\n- [ ] Ship")).status, 200);
    assert.equal(calls[0].args.p_actor, "member");
    assert.equal(calls[0].args.p_kind, "markdown");
    assert.equal(calls[1].text, "# Notes\n- [ ] Ship");
    assert.equal(calls[1].options.contentType, "text/markdown");
    assert.equal(calls[2].name, "cancel_devug_attachment");
  } finally {
    delete globalThis.Deno;
    delete globalThis.attachmentTestClient;
    delete globalThis.attachmentTestValidator;
  }
});
