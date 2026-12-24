/* Disputa: abre a tabela e o link do capitão mesmo sem sinal (a última versão vista). */
const VERSAO = "disputa-v1";
const PAGINAS = [/^\/t\//, /^\/capitao\//];
const ESTATICO = [/^\/_next\/static\//, /^\/img\//, /^\/icon\.png$/];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (ESTATICO.some((r) => r.test(url.pathname))) {
    e.respondWith(caches.open(VERSAO).then(async (c) => {
      const guardado = await c.match(req);
      if (guardado) return guardado;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    }));
    return;
  }
  if (req.mode === "navigate" && PAGINAS.some((r) => r.test(url.pathname))) {
    e.respondWith(fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
      return r;
    }).catch(async () => (await caches.match(req)) || new Response("Sem internet e esta página ainda não foi aberta neste aparelho.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })));
  }
});
