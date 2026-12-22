// Stamps sw.js with a version made from the contents of every file it keeps,
// so phones pick up the new copy after any change.
//
// Usage: node tools/stamp-sw.mjs

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function swFiles(text) {
  const list = text.match(/const FILES = \[([\s\S]*?)\];/);
  return list ? [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
}

export function contentHash(folder, files) {
  const h = createHash('sha256');
  for (const f of files) {
    if (f === './') continue;
    h.update(f);
    h.update(readFileSync(join(folder, f)));
  }
  return h.digest('hex').slice(0, 12);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = join(root, 'sw.js');
  const text = readFileSync(path, 'utf8');
  const version = 'wordcatcher-' + contentHash(root, swFiles(text));
  writeFileSync(path, text.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`));
  console.log(`sw.js stamped: ${version}`);
}
