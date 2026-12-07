import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { MONOREPO_ROOT, discoverKits } from './lib/cli-helpers.mjs';
import { collectKitSurface, renderHubHtml, renderKitPageHtml } from './lib/preview-html.mjs';

const HUB_DIR = join(MONOREPO_ROOT, 'preview');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function buildPreviewHub(rootDir = MONOREPO_ROOT) {
  const hubDir = join(rootDir, 'preview');
  const kits = discoverKits(rootDir);
  const surfacesBySlug = new Map();

  rmSync(hubDir, { recursive: true, force: true });
  mkdirSync(hubDir, { recursive: true });

  for (const kit of kits) {
    const surface = collectKitSurface(kit);
    surfacesBySlug.set(kit.slug, surface);
    const kitPreviewDir = join(hubDir, kit.slug);
    mkdirSync(kitPreviewDir, { recursive: true });
    writeFileSync(
      join(kitPreviewDir, 'index.html'),
      renderKitPageHtml(kit, surface, kits),
      'utf8',
    );
  }

  writeFileSync(join(hubDir, 'index.html'), renderHubHtml(kits, surfacesBySlug), 'utf8');
  console.log(`✓ Built unified catalog & API docs hub for ${kits.length} kits at ${hubDir}`);
}

function servePreviewHub(port) {
  if (!existsSync(join(HUB_DIR, 'index.html'))) {
    buildPreviewHub();
  }
  const server = createServer((req, res) => {
    const rawPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
    const cleanPath = rawPath === '/' ? '/index.html' : rawPath;
    let absPath = resolve(HUB_DIR, `.${cleanPath}`);
    if (absPath !== HUB_DIR && !absPath.startsWith(`${HUB_DIR}/`)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (existsSync(absPath) && statSync(absPath).isDirectory()) {
      absPath = join(absPath, 'index.html');
    }
    if (!existsSync(absPath) || !statSync(absPath).isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const contentType = MIME_TYPES[extname(absPath).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(readFileSync(absPath));
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`LinearBits Kits Catalog Hub listening at http://127.0.0.1:${port}/`);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mode = process.argv[2] ?? 'build';
  if (mode === 'build') {
    buildPreviewHub();
  } else if (mode === 'preview') {
    const portIndex = process.argv.indexOf('--port');
    const port = portIndex >= 0 ? Number(process.argv[portIndex + 1]) || 4173 : 4173;
    buildPreviewHub();
    servePreviewHub(port);
  } else {
    console.error('Usage: node scripts/preview-hub.mjs [build|preview] [--port <port>]');
    process.exit(1);
  }
}
