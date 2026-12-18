const cacheName='bkrent-shell-v1';
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(['/app','/style.css','/ui.js','/icon-192.png']))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==cacheName&&key.startsWith('bkrent-shell-')).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin||event.request.method!=='GET'||url.pathname.startsWith('/api/')) return;
  if(event.request.mode==='navigate'){
    if(!['/app','/app/'].includes(url.pathname)) return;
    event.respondWith(fetch(event.request).catch(()=>caches.match('/app')));
  } else if(['/style.css','/ui.js','/icon-192.png'].includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(()=>caches.match(event.request)));
  }
});
