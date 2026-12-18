import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { readFileSync } from 'node:fs';

export const bridgeUrl='https://bridge.playgama.com/v2/stable/playgama-bridge.js';
export const portals=['crazygames-basic','playgama'];

export function checkFiles(files) {
  const names=Object.keys(files);
  if (!files['index.html']?.length) throw Error('Missing root index.html');
  if (names.length>1500) throw Error('Too many game files');
  let size=0;
  for (const name of names) {
    if (!/^[A-Za-z0-9_-][A-Za-z0-9_./-]*$/.test(name) || name.includes('..') ||
      !/\.(html|js|css|json|glb|jpg|png|webp|svg|woff2?|txt|wasm)$/.test(name)) {
      throw Error('Unexpected game file '+name);
    }
    size+=files[name].length;
  }
  // Conservative project budget covering even a full, uncached download.
  if (size>18_000_000) throw Error('Total files exceed the 18 MB project limit');
  return {size,count:names.length};
}

// Input is a production build only. No source tree, saves, or development server.
export function archive(assets,portal) {
  if (!portals.includes(portal)) throw Error('Unknown portal');
  const files=Object.create(null);
  for (const [path,body] of assets) {
    const name=path.replace(/^\//,'');
    files[name]=typeof body==='string' ? strToU8(body) : body;
  }
  files['LICENSE.txt']=readFileSync('LICENSE');
  files['THIRD-PARTY.txt']=readFileSync('THIRD_PARTY_NOTICES.md');
  checkFiles(files);
  const html=strFromU8(files['index.html']);
  if (!html.includes('</head>') || /<script[^>]+src=["'](?:https?:)?\/\//i.test(html)) {
    throw Error('Expected local HTML entry with no external scripts');
  }
  if (portal==='playgama') {
    files['index.html']=strToU8(html.replace('<head>','<head>\n    <script src="'+bridgeUrl+'"></script>'));
    files['playgama-bridge-config.json']=strToU8(JSON.stringify({
      $schema:'https://bridge.playgama.com/v2/stable/schema.json',
      device:{supportedOrientations:['landscape','portrait']},
    }));
  }
  const bytes=zipSync(files,{level:9});
  const manifest=checkFiles(unzipSync(bytes));
  return {bytes,...manifest};
}
