import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const rootManifestPath = join(ROOT, 'fractal.manifest.json');
if (!existsSync(rootManifestPath)) {
  throw new Error('Missing fractal.manifest.json');
}

const root = JSON.parse(readFileSync(rootManifestPath, 'utf8'));
if (!root.application?.id || !root.kernel?.fixedStepHz || !Array.isArray(root.cells)) {
  throw new Error('Invalid root fractal.manifest.json structure');
}

const cellIds = new Set();
const parentIds = new Set();
const allOwned = new Set();
const countsByLevel = { parent: 0, child: 0, grandchild: 0 };

function validateManifestNode(manifestRelPath, expectedId, expectedLevel, expectedParentId) {
  const absPath = join(ROOT, manifestRelPath);
  if (!existsSync(absPath)) {
    throw new Error(`Missing manifest: ${manifestRelPath}`);
  }
  const manifest = JSON.parse(readFileSync(absPath, 'utf8'));
  if (manifest.id !== expectedId) {
    throw new Error(`Cell id mismatch: ${manifest.id} !== ${expectedId} (${manifestRelPath})`);
  }
  const actualLevel = manifest.level ?? expectedLevel;
  if (actualLevel !== expectedLevel) {
    throw new Error(`Level mismatch for ${manifest.id}: expected ${expectedLevel}, got ${actualLevel}`);
  }
  if (expectedParentId && manifest.parentCell !== expectedParentId) {
    throw new Error(`parentCell mismatch for ${manifest.id}: expected ${expectedParentId}, got ${manifest.parentCell}`);
  }
  if (cellIds.has(manifest.id)) {
    throw new Error(`Duplicate cell id: ${manifest.id}`);
  }
  cellIds.add(manifest.id);
  countsByLevel[expectedLevel]++;

  const entryPath = join(absPath, '..', manifest.entry);
  if (!existsSync(entryPath)) {
    throw new Error(`Missing entry file for ${manifest.id}: ${entryPath}`);
  }

  for (const owned of manifest.owns || []) {
    if (allOwned.has(owned)) {
      throw new Error(`Duplicate resource ownership "${owned}" in ${manifest.id}`);
    }
    allOwned.add(owned);
  }

  const nextLevel = expectedLevel === 'parent' ? 'child' : expectedLevel === 'child' ? 'grandchild' : null;
  for (const childRef of manifest.children || []) {
    if (!childRef.enabled) continue;
    if (!nextLevel) {
      throw new Error(`Depth exceeded: ${manifest.id} (${expectedLevel}) cannot register child "${childRef.id}"`);
    }
    validateManifestNode(childRef.manifest, childRef.id, nextLevel, manifest.id);
  }
}

for (const ref of root.cells) {
  if (!ref.enabled) continue;
  parentIds.add(ref.id);
  validateManifestNode(ref.manifest, ref.id, 'parent', undefined);
}

// One folder is one removable, independently tested playstyle.
const featureDir = join(ROOT, 'src/features');
for (const id of existsSync(featureDir) ? readdirSync(featureDir) : []) {
  const dir = join(featureDir,id);
  const spec = JSON.parse(readFileSync(join(dir,'feature.manifest.json'),'utf8'));
  if (!/^[a-z][a-z0-9-]+$/.test(id) || id !== spec.id || spec.owner !== id || cellIds.has(id) ||
      Object.hasOwn(root.slices,id) || !existsSync(join(dir,'index.ts')) || !existsSync(join(dir,'piet.test.ts')) ||
      (spec.setupB !== undefined && typeof spec.setupB !== 'boolean')) {
    throw new Error('Invalid playstyle folder ' + id);
  }
  cellIds.add(id);
  root.slices[id] = spec;
}
for (const [id, spec] of Object.entries(root.slices)) {
  if (!spec.group) throw new Error('Missing Settings group for ' + id);
  if (!cellIds.has(spec.owner) || typeof spec.defaultOn !== 'boolean' || !spec.label || !spec.hint) {
    throw new Error('Invalid player slice ' + id);
  }
  const seen = new Set([id]);
  for (let key = spec.requires; key; key = root.slices[key].requires) {
    if (!Object.hasOwn(root.slices, key) || seen.has(key)) throw new Error('Invalid slice dependency at ' + key);
    seen.add(key);
  }
}

for (const stageGroup of ['simulation', 'presentation']) {
  for (const stage of root.pipelines?.[stageGroup] || []) {
    if (!parentIds.has(stage.cell)) {
      throw new Error(`Pipeline stage ${stage.stage} references unknown parent cell "${stage.cell}"`);
    }
  }
}

console.log(
  `Manifest validation OK: ${countsByLevel.parent} parents, ${countsByLevel.child} children, ${countsByLevel.grandchild} grandchildren, ${allOwned.size} owned domains, ${Object.keys(root.slices).length} feature switches.`,
);
