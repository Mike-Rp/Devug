import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = (await readFile(new URL('../src/lib/bug-screenshots.ts', import.meta.url), 'utf8')).replace("import { supabase } from './supabase'", 'const supabase = null')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { validateScreenshots } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
test('screenshots are optional and image count, MIME type, and size are checked before upload', () => {
  assert.doesNotThrow(() => validateScreenshots([]))
  assert.doesNotThrow(() => validateScreenshots([{ type: 'image/png', size: 5242880 }], 2))
  assert.throws(() => validateScreenshots([{ type: 'image/png', size: 10 }], 3), /up to 3/)
  assert.throws(() => validateScreenshots([{ type: 'image/svg+xml', size: 10 }]), /PNG, JPG, or WebP/)
  assert.throws(() => validateScreenshots([{ type: 'image/jpeg', size: 5242881 }]), /5 MB/)
})
