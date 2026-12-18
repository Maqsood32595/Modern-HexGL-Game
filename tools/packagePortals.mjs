import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { archive, portals } from './portalArchive.mjs';

const assets=new Map();
for(const entry of readdirSync('dist',{recursive:true,withFileTypes:true})) {
  if(!entry.isFile()) continue;
  const path=join(entry.parentPath,entry.name);
  assets.set(relative('dist',path).replaceAll('\\','/'),readFileSync(path));
}
mkdirSync('.local',{recursive:true});
for(const portal of portals) {
  const {bytes,size,count}=archive(assets,portal);
  const path='.local/slipvolt-racing-'+portal+'.zip';
  writeFileSync(path,bytes);
  console.log(path, count,'files,',size,'bytes unpacked,',bytes.length,'bytes zipped');
}
