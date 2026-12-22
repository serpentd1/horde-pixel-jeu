/* Horde Pixel - service worker (1.5.0)
   Reseau d'abord pour tout (page, version.json, icones) : le cache ne sert qu'en secours hors ligne.
   Il ne bloque donc jamais une mise a jour. Les anciens caches sont supprimes a l'activation. */
const CACHE = 'horde-pixel-v150';
const BASE = ['./', 'index.html', 'version.json', 'manifest.webmanifest', 'icone_192.png', 'icone_512.png', 'partage.png'];
const ATTENTE = 8000;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(BASE.map(async u => { try { const r = await fetch(new Request(u, { cache: 'reload' })); if (r && r.ok) await c.put(cle(u), r); } catch (x) {} }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) { if (k !== CACHE && k.indexOf('horde-pixel') === 0) await caches.delete(k); }
    await self.clients.claim();
  })());
});

/* cle de cache : adresse sans parametres (?t=..., ?l=...), la racine pointe sur index.html */
function cle(u) {
  const x = new URL(u, self.registration.scope);
  let p = x.pathname;
  if (p.endsWith('/')) p += 'index.html';
  return new Request(x.origin + p);
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  if (u.pathname.indexOf(new URL(self.registration.scope).pathname) !== 0) return;
  e.respondWith(reseauDabord(r));
});

async function reseauDabord(r) {
  const c = await caches.open(CACHE);
  const k = cle(r.url);
  try {
    /* 'no-cache' : revalide aupres du serveur, jamais de copie perimee du navigateur ; 'no-store' demande par la page est respecte */
    const opts = r.cache === 'no-store' ? undefined : { cache: 'no-cache' };
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ATTENTE);
    let rep;
    try { rep = await fetch(r.mode === 'navigate' ? new Request(r.url, { cache: 'no-cache', signal: ctl.signal }) : new Request(r, Object.assign({ signal: ctl.signal }, opts || {}))); }
    finally { clearTimeout(t); }
    if (rep && rep.ok) { try { await c.put(k, rep.clone()); } catch (x) {} }
    return rep;
  } catch (x) {
    const m = await c.match(k, { ignoreSearch: true });
    if (m) return m;
    if (r.mode === 'navigate') { const i = await c.match(cle('index.html')); if (i) return i; }
    return new Response('Hors ligne', { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
