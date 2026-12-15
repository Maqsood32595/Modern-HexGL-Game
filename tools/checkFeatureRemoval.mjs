import { cpSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const project = realpathSync(process.cwd());
const features = join(project,'src','features');
const ids = readdirSync(features);
const args = process.argv.slice(2);
const omitted = args.length === 1 && args[0] === '--all' ? ids : args;
if (!omitted.length || omitted.some(id => !ids.includes(id))) {
  throw Error('Supply one or more feature folder names, or --all');
}

// A disposable tree under .local resolves tools from the parent node_modules.
// No changes to the working source, Git index, live game or browser profile.
const local = join(project,'.local');
mkdirSync(local,{recursive:true});
if (realpathSync(local) !== local) throw Error('Unexpected temporary root');
const dir = mkdtempSync(join(local,'remove-check-'));
function run(path,...params) {
  const result = spawnSync(process.execPath,[join(project,path),...params],{cwd:dir,stdio:'inherit'});
  if (result.error || result.status !== 0) throw result.error ?? Error('Removal check failed in '+path);
}
try {
  console.log('Building a separate copy without',omitted.join(', '));
  for (const name of ['src','public','tests','tools','index.html','fractal.manifest.json','package.json',
    'tsconfig.json','vite.config.ts','vitest.config.ts','playwright.config.ts']) {
    cpSync(join(project,name),join(dir,name),{recursive:true,
      filter: file => !(dirname(file)===features && omitted.includes(basename(file))) && !basename(file).startsWith('shot_') });
  }
  run('tools/validateManifest.mjs');
  run('tools/validateDependencies.mjs');
  run('node_modules/typescript/bin/tsc','--noEmit');
  run('node_modules/vitest/vitest.mjs','run','--no-cache','--no-isolate','--maxWorkers=2','--reporter=dot');
  run('node_modules/vite/bin/vite.js','build','--logLevel','error');
  console.log('Removal verified for',omitted.length,'features');
} finally {
  if (dirname(realpathSync(dir)) === local && basename(resolve(dir)).startsWith('remove-check-')) {
    rmSync(dir,{recursive:true,force:true,maxRetries:3});
  } else {
    console.error('Unexpected temporary path, leaving it untouched');
    process.exitCode = 1;
  }
}
