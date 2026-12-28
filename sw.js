/* YC Assistant service worker (v1.16).
   For full offline shell this file must be served from the site root
   as /sw.js when publishing (e.g. copy assets/sw.js to the Vercel
   project root). Registered from assets/ it can only control assets/. */
var CACHE = "yc-shell-v1.16";
var SHELL = [
  "./",
  "index.html",
  "assets/logo.webp",
  "assets/logo-192.png",
  "assets/mascot-face.webp",
  "assets/mascot.webp",
  "assets/manifest.webmanifest",
  "assets/offline.html"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () {
        /* cache what exists; never block install on one missing file */
        return Promise.all(SHELL.map(function (url) {
          return cache.add(url).catch(function () {});
        }));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  /* Never cache API/auth/AI traffic. */
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    /* Network-first for the page, cached shell / offline page as fallback. */
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put("./", copy); });
        return res;
      }).catch(function () {
        return caches.match("./").then(function (hit) {
          return hit || caches.match("assets/offline.html");
        });
      })
    );
    return;
  }

  /* Cache-first for static assets, refreshed in the background. */
  event.respondWith(
    caches.match(req).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});
