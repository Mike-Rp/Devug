import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
const allowed = new Set(['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SITE_URL']);
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await scan(file); continue; }
    if (!/\.(?:ts|tsx)$/.test(file) || entry.name.startsWith('.tmp-')) continue;
    const text = await readFile(file, 'utf8');
    for (const match of text.matchAll(/import\.meta\.env(?:\.([A-Z][A-Z0-9_]*)|\[['"]([^'"]+)['"]\])/g)) {
      const name = match[1] ?? match[2];
      if (!allowed.has(name) && !['DEV', 'PROD', 'MODE', 'BASE_URL', 'SSR'].includes(name)) throw new Error(`${file}: review this public environment reference: ${name}`);
    }
    if (/import\.meta\.env\s*\[\s*(?!['"])/.test(text) || /\.\.\.import\.meta\.env/.test(text)) throw new Error(`${file}: dynamically exposing environment values is not allowed`);
  }
}
await scan('src');
console.log('Client environment allowlist: OK');
