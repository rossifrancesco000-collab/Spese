// Le mie spese: tiene una copia dell'app sul telefono, così si apre anche senza Internet.
// Con la rete prova sempre a prendere la versione più recente; i dati delle spese non passano di qui.
const CACHE = 'le-mie-spese-1', PAGINA = './', FILE = [PAGINA, 'apple-touch-icon.png'];
// si conserva solo il manuale che l'app chiede, quello della lingua in uso
const MANUALI = ['it', 'en', 'fr', 'de', 'es'].map(l => `manuale-${l}.json`);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(x => x.startsWith('le-mie-spese-') && x !== CACHE).map(x => caches.delete(x))))
    .then(async () => { const c = await caches.open(CACHE); for (const r of await c.keys()) if (r.url.endsWith('.pdf')) await c.delete(r); })
    .then(() => self.clients.claim()));
});

const aggiorna = async (chiave) => {
  const r = await fetch(new Request(chiave, { cache: 'no-cache' }));
  if (r.ok && !r.redirected) await (await caches.open(CACHE)).put(chiave, r.clone());
  return r;
};

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  const resto = u.href.slice(registration.scope.length).split(/[?#]/)[0];
  if (r.mode === 'navigate' && (resto === '' || resto === 'index.html')) {
    const rete = aggiorna(PAGINA);
    e.waitUntil(rete.catch(() => {}));
    e.respondWith((async () => {
      const copia = await caches.match(PAGINA);
      if (!copia) return rete;
      // se la rete è lenta o assente, dopo 3 secondi si apre la copia salvata
      const attesa = new Promise(f => setTimeout(f, 3000, copia.clone()));
      return Promise.race([rete.then(x => x.ok ? x : copia, () => copia), attesa]);
    })());
  } else if (FILE.includes(resto) && resto) {
    e.respondWith(caches.match(resto).then(c => c || fetch(r)));
    e.waitUntil(aggiorna(resto).catch(() => {}));
  } else if (MANUALI.includes(resto)) {
    const rete = aggiorna(resto);
    e.waitUntil(rete.catch(() => {}));
    e.respondWith((async () => {
      const copia = await caches.match(resto);
      if (!copia) return rete;
      return Promise.race([rete.then(x => x.ok ? x : copia, () => copia), new Promise(f => setTimeout(f, 3000, copia.clone()))]);
    })());
  }
});
