var CACHE_NAME = "voice-pacman-v2"

var ASSETS = [
  "/",
  "/index.html",
  "/style.css",
  "/pacman.js",
  "/voice.js",
  "/llm.js",
  "/app.js",
  "/BD_Cartoon_Shout-webfont.ttf"
]

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  )
})

self.addEventListener("fetch", function (event) {
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request))
  )
})
