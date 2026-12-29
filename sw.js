/* YC Assistant service worker (v1.24: Web Push; APK uses native polling bridge).
   For full offline shell this file must be served from the site root
   as /sw.js when publishing (e.g. copy assets/sw.js to the Vercel
   project root). Registered from assets/ it can only control assets/,
   but push events still arrive here either way. */
var CACHE = "yc-shell-v1.27";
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

/* ---- v1.21 Web Push (yc-push Edge Function broadcasts) ---- */
function appBaseUrl() {
  /* Scope is either the site root or .../assets/ when registered
     from assets/; the app itself lives one level up in that case. */
  var scope = self.registration.scope;
  return scope.replace(/assets\/$/, "");
}

self.addEventListener("push", function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : "" };
  }
  var title = data.title || "YC Assistant";
  var base = appBaseUrl();
  var options = {
    body: data.body || "",
    icon: base + "assets/logo-192.png",
    badge: base + "assets/logo-192.png",
    dir: "rtl",
    lang: "ar",
    tag: data.tag || "yc-assistant",
    data: { url: data.url || base }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) ||
    appBaseUrl();
  var absolute = new URL(target, appBaseUrl()).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then(function (clientList) {
        for (var i = 0; i < clientList.length; i++) {
          var client = clientList[i];
          if (client.url.indexOf(appBaseUrl()) === 0 && "focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(absolute);
      })
  );
});
