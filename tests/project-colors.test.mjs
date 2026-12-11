import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = await readFile(new URL('../src/lib/project-colors.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } })
const { normalizeProjectHex } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
test('custom project colors accept and normalize six-digit hex only', () => {
  for (const value of ['abcdef', '#abcdef', ' #ABCDEF ']) assert.equal(normalizeProjectHex(value), '#ABCDEF')
  for (const value of ['', '#abc', '12345678', 'GGGGGG', '#12345Z', 'red', 'url(test)', '##ABCDEF']) assert.equal(normalizeProjectHex(value), null)
})
