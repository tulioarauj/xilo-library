// Cliente HTTP das integrações externas de livros.
// - Tempo limite em cada requisição (AbortController).
// - Limitador por provedor: no máximo `max` requisições a cada `per` ms; além disso, espera a vez.
// - Pausa o provedor depois de 429/403 (Retry-After ou 60 s): as chamadas devolvem null na hora.
// - Cache de respostas (memória e, se houver, localStorage) com validade por provedor; 404 fica em cache por pouco tempo.
// - Pedidos iguais ao mesmo tempo viram um só.
// - Log em memória das últimas chamadas (getLog), sem enviar nada a lugar nenhum.
// getJson nunca lança erro: falha, tempo esgotado ou provedor pausado devolvem null.
// Sem dependências do navegador: tudo (fetch, relógio, armazenamento) pode ser injetado nos testes.

const PREFIX = 'xiloHttp:';
// store: false = cache só na memória (para fontes cujos termos não permitem guardar cópias)
const DEFAULTS = { timeout: 6000, ttl: 864e5, negTtl: 6e5, max: 20, per: 6e4, cooldown: 6e4, store: true };

// No armazenamento: no máximo storeMax respostas de até storeBytes cada (o localStorage é dividido com o resto do app)
export function createHttp({ fetch: f = (...a) => globalThis.fetch(...a), now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)), storage = null, limits = {}, logSize = 100, memSize = 200, storeMax = 100, storeBytes = 20000 } = {}) {
  const mem = new Map(), inflight = new Map(), slots = {}, pausedUntil = {}, log = [];
  const opt = p => ({ ...DEFAULTS, ...(limits[p] || {}) });

  const addLog = e => { log.push({ t: now(), ...e }); if (log.length > logSize) log.splice(0, log.length - logSize); };
  const shortUrl = u => { try { const x = new URL(u); return x.host + x.pathname; } catch (e) { return String(u).slice(0, 120); } };

  // Cache: { v: valor, x: expira em }
  const cacheGet = k => {
    let e = mem.get(k);
    if (!e && storage) { try { const s = storage.getItem(PREFIX + k); if (s) e = JSON.parse(s); } catch (err) { /* armazenamento indisponível */ } }
    if (!e) return undefined;
    if (e.x <= now()) { mem.delete(k); if (storage) try { storage.removeItem(PREFIX + k); } catch (err) { /* */ } return undefined; }
    mem.delete(k); mem.set(k, e); // mais recente no fim
    return e.v;
  };
  const cacheSet = (k, v, ttl, store = true) => {
    if (!(ttl > 0)) return;
    const e = { v, x: now() + ttl };
    mem.set(k, e); while (mem.size > memSize) mem.delete(mem.keys().next().value);
    if (!storage || !store) return;
    try {
      const s = JSON.stringify(e); if (s.length > storeBytes) return;
      const ks = []; for (let i = 0; i < storage.length; i++) { const x = storage.key(i); if (x && x.startsWith(PREFIX) && x !== PREFIX + k) ks.push(x); }
      if (ks.length >= storeMax) {
        const exp = ks.map(x => { try { return [x, JSON.parse(storage.getItem(x)).x || 0]; } catch (err) { return [x, 0]; } }).sort((a, b) => a[1] - b[1]);
        exp.slice(0, ks.length - storeMax + 1).forEach(([x]) => storage.removeItem(x));
      }
      storage.setItem(PREFIX + k, s);
    } catch (err) { /* cheio ou indisponível: fica só na memória */ }
  };
  // Remove do armazenamento o que já venceu
  const prune = () => {
    if (!storage) return;
    try {
      const ks = []; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(PREFIX)) ks.push(k); }
      for (const k of ks) { try { const e = JSON.parse(storage.getItem(k)); if (!e || e.x <= now()) storage.removeItem(k); } catch (err) { storage.removeItem(k); } }
    } catch (err) { /* */ }
  };
  prune();

  // Janela deslizante: espera até haver vaga
  async function takeSlot(p) {
    const { max, per } = opt(p), q = slots[p] || (slots[p] = []);
    for (;;) {
      const t = now(); while (q.length && q[0] <= t - per) q.shift();
      if (q.length < max) { q.push(t); return; }
      await sleep(q[0] + per - t);
    }
  }

  async function doFetch(url, p, o) {
    if ((pausedUntil[p] || 0) > now()) { addLog({ provider: p, url: shortUrl(url), status: 'paused' }); return { v: null }; }
    await takeSlot(p);
    const ac = typeof AbortController === 'function' ? new AbortController() : null, t0 = now();
    const timer = ac ? setTimeout(() => ac.abort(), o.timeout) : null;
    try {
      const r = await f(url, { signal: ac ? ac.signal : undefined, headers: o.headers });
      if (r.status === 429 || r.status === 403) {
        const ra = +(r.headers && r.headers.get ? r.headers.get('Retry-After') : 0);
        pausedUntil[p] = now() + (ra > 0 ? ra * 1000 : o.cooldown);
        addLog({ provider: p, url: shortUrl(url), status: r.status, ms: now() - t0 });
        return { v: null };
      }
      if (!r.ok) { addLog({ provider: p, url: shortUrl(url), status: r.status, ms: now() - t0 }); return { v: null, neg: r.status === 404 }; }
      const v = await r.json();
      addLog({ provider: p, url: shortUrl(url), status: r.status, ms: now() - t0 });
      return { v, ok: true };
    } catch (e) {
      addLog({ provider: p, url: shortUrl(url), status: e && e.name === 'AbortError' ? 'timeout' : 'error', ms: now() - t0, error: String(e && e.message || e) });
      return { v: null };
    } finally { if (timer) clearTimeout(timer); }
  }

  async function getJson(url, { provider = 'other', ...o } = {}) {
    const op = { ...opt(provider), ...o };
    const hit = cacheGet(url);
    if (hit !== undefined) { addLog({ provider, url: shortUrl(url), status: 'cache' }); return hit; }
    if (inflight.has(url)) return inflight.get(url);
    const pr = doFetch(url, provider, op).then(res => {
      if (res.ok) cacheSet(url, res.v, op.ttl, op.store); else if (res.neg) cacheSet(url, null, op.negTtl, op.store);
      return res.v;
    }).finally(() => inflight.delete(url));
    inflight.set(url, pr);
    return pr;
  }

  return { getJson, getLog: () => log.slice(), clearCache: () => { mem.clear(); if (storage) { const ks = []; try { for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(PREFIX)) ks.push(k); } ks.forEach(k => storage.removeItem(k)); } catch (e) { /* */ } } } };
}
