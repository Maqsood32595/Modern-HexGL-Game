import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const SRC = join(ROOT, 'src');
const CELLS_DIR = join(SRC, 'cells');

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|js|mjs)$/.test(entry)) files.push(full);
  }
  return files;
}

/** Extracts [parent, child, grandchild] fractal scope path segments under src/cells/ */
function extractFractalScope(relPosix) {
  const m = relPosix.match(/^cells\/([^/]+)(?:\/children\/([^/]+)(?:\/children\/([^/]+))?)?/);
  if (!m) return null;
  return {
    parent: m[1] ?? null,
    child: m[2] ?? null,
    grandchild: m[3] ?? null,
  };
}

const IMPORT_RE = /(?:import|export)\s+(?:[^;]*?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const violations = [];

for (const file of walk(SRC)) {
  const rel = relative(SRC, file).replace(/\\/g, '/');
  const srcScope = extractFractalScope(rel);
  const content = readFileSync(file, 'utf8');

  for (const m of content.matchAll(IMPORT_RE)) {
    const spec = m[1] || m[2] || '';
    if (!spec.startsWith('.')) continue;
    const targetAbs = resolve(file, '..', spec);
    const targetRel = relative(SRC, targetAbs).replace(/\\/g, '/');
    const dstScope = extractFractalScope(targetRel);
    const targetFeature = targetRel.match(/^features\/([^/]+)\//)?.[1];
    if (targetFeature && !rel.startsWith('features/' + targetFeature + '/')) {
      violations.push(rel + ' must not import a removable feature directly');
    }

    if (srcScope && dstScope && srcScope.parent !== dstScope.parent) {
      violations.push(`${rel} imports forbidden cross-parent cell "${spec}" (${dstScope.parent})`);
    }
    if (!srcScope && dstScope && !rel.startsWith('bootstrap/')) {
      violations.push(`${rel} outside bootstrap imports cell internal "${spec}"`);
    }
    if (!srcScope && dstScope && !/\/index(?:\.ts)?$/.test(targetRel) && targetRel !== `cells/${dstScope.parent}`) {
      violations.push(`${rel} imports non-entry cell file "${targetRel}"`);
    }

    // Sibling child isolation inside the same parent
    if (srcScope?.child && dstScope?.child && srcScope.child !== dstScope.child) {
      violations.push(`${rel} imports forbidden sibling child cell "${dstScope.child}" directly`);
    }

    // Sibling grandchild isolation inside the same child
    if (srcScope?.grandchild && dstScope?.grandchild && srcScope.grandchild !== dstScope.grandchild) {
      violations.push(`${rel} imports forbidden sibling grandchild cell "${dstScope.grandchild}" directly`);
    }
  }
}

if (violations.length > 0) {
  console.error('Fractal Kernel dependency boundary violations:\n' + violations.join('\n'));
  process.exit(1);
}

console.log(`Dependency validation OK across ${walk(CELLS_DIR).length} cell files.`);
