/* Fênix Datas e Lembretes — service worker único (v2.0): abre sem internet + avisos com o app fechado */
var VERSAO_CACHE = 'fenix-datas-v2.0';
var MESMA_ORIGEM_FIXOS = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
var HOSTS_CACHEAVEIS = ['www.gstatic.com', 'cdnjs.cloudflare.com'];

/* Avisos com o app fechado (Firebase Cloud Messaging). Se não carregar (sem internet), o cache continua valendo. */
try {
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
  firebase.initializeApp({
    apiKey: "AIzaSyB4c2NL016DdpqCCenku4RkRL23G6ULF3o",
    authDomain: "fenix-datas-e-lembretes.firebaseapp.com",
    projectId: "fenix-datas-e-lembretes",
    storageBucket: "fenix-datas-e-lembretes.firebasestorage.app",
    messagingSenderId: "255365262242",
    appId: "1:255365262242:web:992693ec7d1ff5e52020fb"
  });
  var messaging = firebase.messaging();
  /* A Cloud Function envia só "data"; o aviso é montado aqui. */
  messaging.onBackgroundMessage(function (payload) {
    var d = (payload && payload.data) || {};
    self.registration.showNotification(d.titulo || 'Fênix Datas e Lembretes', {
      body: d.corpo || '', tag: d.tag || 'fenix-aviso', icon: 'icon-192.png', data: { url: d.url || './' }
    });
  });
} catch (e) { /* sem push neste momento */ }

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
      for (var i = 0; i < lista.length; i++) { if ('focus' in lista[i]) return lista[i].focus(); }
      return clients.openWindow(url);
    })
  );
});

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSAO_CACHE).then(function (c) {
      return Promise.all(MESMA_ORIGEM_FIXOS.map(function (u) { return c.add(u).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.filter(function (n) { return n !== VERSAO_CACHE; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var mesmaOrigem = url.origin === self.location.origin;
  if (!mesmaOrigem && HOSTS_CACHEAVEIS.indexOf(url.hostname) < 0) return;   // Firestore, Auth e demais APIs vão direto à rede

  if (req.mode === 'navigate') {   // página: rede primeiro (pega a versão nova), cache se estiver sem internet
    event.respondWith(
      fetch(req).then(function (resp) {
        var copia = resp.clone(); caches.open(VERSAO_CACHE).then(function (c) { c.put('index.html', copia); });
        return resp;
      }).catch(function () { return caches.match('index.html').then(function (r) { return r || caches.match('./'); }); })
    );
    return;
  }
  event.respondWith(   // demais arquivos: usa o cache e atualiza em segundo plano
    caches.match(req).then(function (emCache) {
      var rede = fetch(req).then(function (resp) {
        if (resp && (resp.status === 200 || resp.type === 'opaque')) { var copia = resp.clone(); caches.open(VERSAO_CACHE).then(function (c) { c.put(req, copia); }); }
        return resp;
      }).catch(function () { return emCache; });
      return emCache || rede;
    })
  );
});
