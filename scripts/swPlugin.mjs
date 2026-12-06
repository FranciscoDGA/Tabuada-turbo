import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function collectDistFiles(dir, rootDir, list = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDistFiles(fullPath, rootDir, list);
    } else if (entry.isFile()) {
      const rel = `/${path.relative(rootDir, fullPath).split(path.sep).join('/')}`;
      if (rel !== '/sw.js') {
        list.push({ rel, fullPath });
      }
    }
  }
  return list;
}

export function tabuadaTurboSwPlugin() {
  return {
    name: 'tabuada-turbo-sw-generator',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      if (!fs.existsSync(distDir)) {
        return;
      }

      const files = collectDistFiles(distDir, distDir)
        .filter((f) => !f.rel.endsWith('.woff'))
        .sort((a, b) => a.rel.localeCompare(b.rel));
      const hash = crypto.createHash('sha256');
      for (const file of files) {
        hash.update(file.rel);
        hash.update(fs.readFileSync(file.fullPath));
      }
      const versionHash = hash.digest('hex').slice(0, 12);
      const cacheName = `tabuada-turbo-v-${versionHash}`;
      const precacheUrls = Array.from(new Set(['/', ...files.map((f) => f.rel)]));

      const swContent = `/* Service Worker gerado automaticamente no build de produção do Tabuada Turbo */
const CACHE_NAME = ${JSON.stringify(cacheName)};
const CACHE_PREFIX = 'tabuada-turbo-';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: false }))
      .then((controlledClients) => {
        // Primeira instalação ativa imediatamente para garantir uso offline sem recarregar;
        // atualizações com sessão aberta aguardam confirmação segura fora de rodada ativa.
        if (controlledClients.length === 0) {
          return self.skipWaiting();
        }
        return undefined;
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match('/index.html')) ||
            (await cache.match('/')) ||
            Response.error()
          );
        }),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) {
        return cached;
      }
      try {
        const network = await fetch(request);
        if (network && network.ok && network.type === 'basic') {
          cache.put(request, network.clone());
        }
        return network;
      } catch {
        return Response.error();
      }
    }),
  );
});
`;

      fs.writeFileSync(path.join(distDir, 'sw.js'), swContent, 'utf8');
    },
  };
}
