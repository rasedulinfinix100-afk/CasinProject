'use strict';

const CACHE_NAME = 'casino-offline-v1';
const OFFLINE_URL = '/offline.html';
const HOME_URL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(HOME_URL, { cache: 'reload' });
      if (response.ok) {
        const html = await response.clone().text();
        await cache.put(HOME_URL, response);
        // Pre-cache local CSS, JavaScript, fonts and images referenced by Home.
        const paths = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)]
          .map((match) => match[1])
          .filter((path) => path.startsWith('/') && !path.startsWith('//'));
        await Promise.all([...new Set(paths)].map(async (path) => {
          try {
            const asset = await fetch(path, { cache: 'reload' });
            if (asset.ok) await cache.put(path, asset);
          } catch (_) {}
        }));
      }
    } catch (_) {}
    try {
      const offline = await fetch(OFFLINE_URL, { cache: 'reload' });
      if (offline.ok) await cache.put(OFFLINE_URL, offline);
    } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('casino-offline-') && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) {
    // Banner and game artwork may be hosted on the public asset bucket.
    if (request.destination !== 'image') return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (_) {
        return new Response('', { status: 504 });
      }
    })());
    return;
  }
  if (/\/(functions|auth|rest)\//.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          await cache.put(request, response.clone());
          if (url.pathname === '/' || url.pathname === '/index.html') {
            await cache.put(HOME_URL, response.clone());
          }
        }
        return response;
      } catch (_) {
        return (await cache.match(request)) ||
          (await cache.match(HOME_URL)) ||
          (await cache.match(OFFLINE_URL)) ||
          new Response('NO INTERNET CONNECTION', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || /\.(?:css|js|png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const network = fetch(request).then((response) => {
        if (response && response.ok) cache.put(request, response.clone());
        return response;
      }).catch(() => null);
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      return (await network) || new Response('', { status: 504 });
    })());
  }
});
