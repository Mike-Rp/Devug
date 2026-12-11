import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = (await readFile(new URL('../src/lib/bug-screenshots.ts', import.meta.url), 'utf8')).replace("import { supabase } from './supabase'", 'const supabase = null').replace("'./parse-json'", JSON.stringify(new URL('../src/lib/parse-json.ts', import.meta.url).href))
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { validateScreenshots, clipboardScreenshots } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
test('screenshots are optional and image count, MIME type, and size are checked before upload', () => {
  assert.doesNotThrow(() => validateScreenshots([]))
  assert.doesNotThrow(() => validateScreenshots([{ name: 'shot.png', type: 'image/png', size: 5242880 }], 2))
  assert.throws(() => validateScreenshots([{ name: 'shot.png', type: 'image/png', size: 10 }], 5), /Max 5 attachments/)
  assert.throws(() => validateScreenshots([{ name: 'shot.svg', type: 'image/svg+xml', size: 10 }]), /Only PNG, JPG, WebP or .md files/)
  assert.throws(() => validateScreenshots([{ name: 'shot.jpg', type: 'image/jpeg', size: 5242881 }]), /5 MB/)
  assert.doesNotThrow(()=>validateScreenshots([{name:'notes.md',type:'',size:1048576}],4))
  assert.throws(()=>validateScreenshots([{name:'notes.md',type:'text/plain',size:1048577}]),/\.md files max 1 MB/)
})
test('clipboard screenshots use image files and leave text/HTML paste alone', () => {
  const image = new File(['image'], 'Screenshot.png', { type: 'image/png' })
  const text = { kind: 'string', type: 'text/plain', getAsFile: () => null }
  const item = { kind: 'file', type: image.type, getAsFile: () => image }
  assert.deepEqual(clipboardScreenshots({ items: [text, item], files: [image] }), [image], 'do not duplicate the file from both clipboard APIs')
  assert.deepEqual(clipboardScreenshots({ items: [text], files: [] }), [])
  assert.deepEqual(clipboardScreenshots({ items: [], files: [image] }), [image])
  assert.deepEqual(clipboardScreenshots({ items: [{ ...item, getAsFile: () => null }], files: [] }), [])
})
