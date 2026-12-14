import { readdirSync, statSync, readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const DIST = join(ROOT, 'dist');

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

const files = walk(DIST);
let rawTotal = 0;
let gzipTotal = 0;
let brotliTotal = 0;
const rows = [];

for (const file of files) {
  const buf = readFileSync(file);
  const gz = gzipSync(buf, { level: 9 }).length;
  const br = brotliCompressSync(buf).length;
  rawTotal += buf.length;
  gzipTotal += gz;
  brotliTotal += br;
  rows.push({
    file: relative(DIST, file).replace(/\\/g, '/'),
    raw: buf.length,
    gzip: gz,
    brotli: br,
  });
}

rows.sort((a, b) => b.gzip - a.gzip);
console.log('=== Bundle Budget Report (dist/) ===');
for (const r of rows) {
  console.log(`${r.file.padEnd(42)} raw=${(r.raw / 1024).toFixed(1)} KB | gzip=${(r.gzip / 1024).toFixed(1)} KB | br=${(r.brotli / 1024).toFixed(1)} KB`);
}
console.log(`TOTAL: raw=${(rawTotal / 1024).toFixed(1)} KB | gzip=${(gzipTotal / 1024).toFixed(1)} KB | br=${(brotliTotal / 1024).toFixed(1)} KB`);

if (gzipTotal > 5_000_000) {
  console.error(`FAIL: gzip transfer ${(gzipTotal / 1e6).toFixed(2)} MB exceeds 5 MB maximum budget.`);
  process.exit(1);
}
if (gzipTotal <= 2_000_000) {
  console.log('PASS: Within preferred < 2 MB compressed transfer target!');
} else {
  console.log('PASS: Within 5 MB hard budget (above 2 MB preferred target).');
}
