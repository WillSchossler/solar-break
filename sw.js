// Change this revision on every release, including asset-only patches.
const revision = "1.5.0";
const prefix = "solar-break:" + self.registration.scope + ":";
const cacheName = prefix + revision;
const assets = [
  "index.html", "manifest.webmanifest", "style.css", "pwa.js",
  "icon-192.png", "icon-512.png", "icon-maskable.png", "icon-180.png",
  "catalog.js", "spectrum.js", "ui.js", "music.js", "controls.js",
  "game.js", "art.js", "vendor/three.min.js", "horizon-scene.js", "horizon.js"
].map(path => new URL(path, self.registration.scope).href);
const shell = new Set(assets);

self.addEventListener("install", event => {
  // Atomic precache. A failed download must leave the previous release in use.
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(url => new Request(url, {cache:"reload"})))));
});
self.addEventListener("message", event => {
  if(event.data === "apply-update") event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith(prefix) && n !== cacheName)
      .map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  if(event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = "";
  url.hash = "";
  const key = url.href === self.registration.scope ? assets[0] : url.href;
  if(!shell.has(key)) return;
  event.respondWith(caches.match(key, {cacheName}).then(hit => hit || fetch(event.request)));
});
