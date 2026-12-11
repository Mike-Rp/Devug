import ts from 'typescript';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await scan(file); continue; }
    if (!file.endsWith('.tsx') || entry.name.startsWith('.tmp-')) continue;
    const source = ts.createSourceFile(file, await readFile(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        if (node.tagName.getText(source) === 'a') {
          const attributes = new Map(node.attributes.properties.filter(ts.isJsxAttribute).map(a => [a.name.getText(source), a.initializer && ts.isStringLiteral(a.initializer) ? a.initializer.text : '']));
          if (attributes.get('target') === '_blank' && !['noopener', 'noreferrer'].every(token => (attributes.get('rel') ?? '').split(/\s+/).includes(token))) throw new Error(`${file}: external window needs rel="noopener noreferrer"`);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
}
await scan('src');
console.log('External-window link protections: OK');
