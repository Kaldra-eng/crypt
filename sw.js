/* CRYPT — service worker : tout est mis en cache à l'installation, puis servi depuis le cache.
   Pour une mise à jour : incrémenter VERSION (crypt-v1 → crypt-v2) et republier. */
"use strict";
const VERSION = "crypt-v1";
const PREFIX = "crypt-";
const FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./LICENCE.txt",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon-180.png"
];
const SCOPE = new URL("./", self.location.href);
const INDEX = new URL("./index.html", self.location.href).href;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // cache: "reload" évite de recopier une ancienne copie du cache HTTP du navigateur.
    await Promise.all(FILES.map(async (f) => {
      const url = new URL(f, SCOPE).href;
      const resp = await fetch(new Request(url, { cache: "reload", credentials: "same-origin" }));
      if (!resp.ok) throw new Error("précache " + f + " : " + resp.status);
      await cache.put(url, resp);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Rien en dehors de notre propre dossier : on ne sert et on ne relaie rien d'autre.
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) {
    event.respondWith(Response.error());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    let hit = await cache.match(req, { ignoreSearch: true });
    if (!hit && req.mode === "navigate") hit = await cache.match(INDEX);
    if (!hit && url.pathname === SCOPE.pathname) hit = await cache.match(INDEX);
    if (hit) return hit;
    // Fichier de notre dossier absent du cache : réseau (uniquement même origine, même dossier).
    try { return await fetch(req); } catch (e) { return Response.error(); }
  })());
});
