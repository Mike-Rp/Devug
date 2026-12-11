import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
let source = await readFile(new URL('../src/lib/avatars.ts', import.meta.url), 'utf8')
source = source.replace(/^import .*$/gm, '')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { validateAvatar, cropGeometry } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('avatars accept only PNG/JPEG/WebP up to 2 MB', () => {
  for (const type of ['image/png', 'image/jpeg', 'image/webp']) assert.equal(validateAvatar({ type, size: 2097152 }), '')
  assert.equal(validateAvatar({ type: 'image/png', size: 2097153 }), 'File too large (max 2 MB)')
  assert.equal(validateAvatar({ type: 'image/svg+xml', size: 100 }), 'Only PNG, JPG or WebP')
})
test('photo cropping always covers the frame and clamps drag positions at each zoom', () => {
  assert.deepEqual(cropGeometry(800, 400, 1, 1000, -500), { scale: .6, x: 120, y: 0 })
  assert.deepEqual(cropGeometry(400, 800, 2, -1000, 500), { scale: 1.2, x: -120, y: 360 })
  const square = cropGeometry(256, 256, 1, 10, 10)
  assert.equal(square.x, 0); assert.equal(square.y, 0)
})
