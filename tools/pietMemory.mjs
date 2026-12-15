import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { URL } from 'node:url';
import { once } from 'node:events';
import { build } from 'vite';
import { archive } from './portalArchive.mjs';

const types = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};

// Serve an isolated production build. The client cannot access the working
// directory, the development server, a stale dist tree or an existing save.
export async function memoryTwin() {
  const bundle = await build({ logLevel: 'error', build: { write: false } });
  const assets = new Map();
  for (const chunk of bundle.output) {
    assets.set('/' + chunk.fileName, chunk.type === 'chunk' ? chunk.code : chunk.source);
  }
  for (const file of readdirSync('public', { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const path = join(file.parentPath, file.name);
    assets.set(path.slice('public'.length).replaceAll('\\', '/'), readFileSync(path));
  }
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const key = path === '/' ? '/index.html' : path;
    if (!assets.has(key)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': types[extname(key)] ?? 'application/octet-stream' });
    res.end(assets.get(key));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    archive:portal=>archive(assets,portal),
    dispose() {
      server.close();
      server.closeAllConnections();
      assets.clear();
    },
  };
}
