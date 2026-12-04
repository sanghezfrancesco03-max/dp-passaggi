/* Service worker di Deter tools: riceve le notifiche (messaggi «solo dati» di Firebase, mandati da Codice.gs → manda_)
   e le mostra. Niente cache: la app si scarica sempre fresca. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var p = {};
  try { p = e.data ? e.data.json() : {}; } catch (x) { p = { data: { titolo: 'Deter tools', testo: e.data ? e.data.text() : '' } }; }
  var d = p.data || p;   // Firebase mette i campi in data
  var titolo = d.titolo || 'Deter tools';
  e.waitUntil(Promise.all([
    self.registration.showNotification(titolo, {
      body: d.testo || '', icon: 'icona.png', badge: 'icona.png', tag: d.tag || d.tipo || 'dp',
      renotify: true, data: { tipo: d.tipo || '' }
    }),
    // App aperta: le si dice di rileggere i dati, così la lista è già aggiornata.
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
      l.forEach(function (c) { c.postMessage({ dp: 'notifica', tipo: d.tipo || '' }); });
    })
  ]));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var base = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    for (var i = 0; i < l.length; i++) if (l[i].url.indexOf(base) === 0 && 'focus' in l[i]) return l[i].focus();
    return self.clients.openWindow(base);
  }));
});
