const prefix = 'workout:' + self.registration.scope
const cacheName = prefix + ':1'
const files = ['./','index.html','style.css','app.js','config.js','firebase.js',
  'app.webmanifest','icon-180.png','icon-192.png','icon-512.png']
self.addEventListener('install', event => event.waitUntil(
  caches.open(cacheName).then(cache => cache.addAll(files.map(f=>new Request(f,{cache:'reload'}))))
))
self.addEventListener('activate', event => event.waitUntil((async()=>{
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix + ':') && key !== cacheName) await caches.delete(key)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url = new URL(event.request.url)
  if(event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(event.request,{ignoreSearch:true})) || fetch(event.request)))
})
