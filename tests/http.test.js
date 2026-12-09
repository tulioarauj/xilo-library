import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttp } from '../public/js/books/http.js';
import { mockFetch, memStorage, fakeClock } from './helpers.js';

test('devolve o JSON e guarda em cache (memória e armazenamento)', async () => {
  const f = mockFetch([[/a\.json/, { status: 200, body: { x: 1 } }]]), st = memStorage();
  const h = createHttp({ fetch: f, storage: st });
  assert.deepEqual(await h.getJson('https://api.test/a.json'), { x: 1 });
  assert.deepEqual(await h.getJson('https://api.test/a.json'), { x: 1 });
  assert.equal(f.calls.length, 1);
  // Outro cliente (como depois de recarregar a página) acha no armazenamento
  const h2 = createHttp({ fetch: f, storage: st });
  assert.deepEqual(await h2.getJson('https://api.test/a.json'), { x: 1 });
  assert.equal(f.calls.length, 1);
});

test('cache vence depois da validade', async () => {
  const c = fakeClock(), f = mockFetch([[/a/, { status: 200, body: 1 }]]);
  const h = createHttp({ fetch: f, now: c.now, limits: { p: { ttl: 1000 } } });
  await h.getJson('https://api.test/a', { provider: 'p' });
  c.t += 999; await h.getJson('https://api.test/a', { provider: 'p' }); assert.equal(f.calls.length, 1);
  c.t += 2; await h.getJson('https://api.test/a', { provider: 'p' }); assert.equal(f.calls.length, 2);
});

test('404 devolve null e fica em cache por pouco tempo; 500 não fica', async () => {
  const c = fakeClock(), f = mockFetch([[/nf/, { status: 404 }], [/err/, { status: 500 }]]);
  const h = createHttp({ fetch: f, now: c.now, limits: { p: { negTtl: 100 } } });
  assert.equal(await h.getJson('https://api.test/nf', { provider: 'p' }), null);
  assert.equal(await h.getJson('https://api.test/nf', { provider: 'p' }), null);
  assert.equal(f.calls.length, 1);
  c.t += 101; await h.getJson('https://api.test/nf', { provider: 'p' }); assert.equal(f.calls.length, 2);
  await h.getJson('https://api.test/err', { provider: 'p' }); await h.getJson('https://api.test/err', { provider: 'p' });
  assert.equal(f.calls.length, 4);
});

test('erro de rede devolve null e fica no log', async () => {
  const h = createHttp({ fetch: mockFetch([[/x/, new Error('offline')]]) });
  assert.equal(await h.getJson('https://api.test/x', { provider: 'p' }), null);
  const l = h.getLog().at(-1);
  assert.equal(l.provider, 'p'); assert.equal(l.status, 'error'); assert.equal(l.url, 'api.test/x');
});

test('tempo limite cancela a requisição', async () => {
  const slow = (url, { signal }) => new Promise((ok, no) => { signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; no(e); }); });
  const h = createHttp({ fetch: mockFetch([[/slow/, slow]]) });
  const t0 = Date.now();
  assert.equal(await h.getJson('https://api.test/slow', { provider: 'p', timeout: 30 }), null);
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(h.getLog().at(-1).status, 'timeout');
});

test('pedidos iguais ao mesmo tempo viram um só', async () => {
  const f = mockFetch([[/a/, { status: 200, body: 7 }]]), h = createHttp({ fetch: f });
  const r = await Promise.all([h.getJson('https://api.test/a'), h.getJson('https://api.test/a')]);
  assert.deepEqual(r, [7, 7]); assert.equal(f.calls.length, 1);
});

test('limitador espera a vaga quando passa do máximo por janela', async () => {
  const c = fakeClock(), f = mockFetch([[/./, { status: 200, body: 1 }]]);
  const h = createHttp({ fetch: f, now: c.now, sleep: c.sleep, limits: { p: { max: 2, per: 1000, ttl: 0 } } });
  await h.getJson('https://api.test/1', { provider: 'p' });
  await h.getJson('https://api.test/2', { provider: 'p' });
  assert.deepEqual(c.slept, []);
  await h.getJson('https://api.test/3', { provider: 'p' });
  assert.deepEqual(c.slept, [1000]);
  assert.equal(f.calls.length, 3);
});

test('429 pausa o provedor pelo Retry-After; outros provedores seguem', async () => {
  const c = fakeClock(), f = mockFetch([[/lim/, { status: 429, headers: { 'Retry-After': '30' } }], [/ok/, { status: 200, body: 1 }]]);
  const h = createHttp({ fetch: f, now: c.now, limits: { p: { ttl: 0 } } });
  assert.equal(await h.getJson('https://api.test/lim', { provider: 'p' }), null);
  assert.equal(await h.getJson('https://api.test/ok', { provider: 'p' }), null); // pausado: nem chama
  assert.equal(f.calls.length, 1);
  assert.equal(h.getLog().at(-1).status, 'paused');
  assert.equal(await h.getJson('https://api.test/ok', { provider: 'q' }), 1);
  c.t += 30_001;
  assert.equal(await h.getJson('https://api.test/ok', { provider: 'p' }), 1);
});

test('armazenamento cheio ou quebrado não impede a resposta', async () => {
  const bad = { length: 0, key: () => null, getItem() { throw new Error('x'); }, setItem() { throw new Error('quota'); }, removeItem() {} };
  const h = createHttp({ fetch: mockFetch([[/a/, { status: 200, body: 2 }]]), storage: bad });
  assert.equal(await h.getJson('https://api.test/a'), 2);
});

test('armazenamento guarda no máximo storeMax respostas pequenas, tirando as que vencem antes', async () => {
  const c = fakeClock(), st = memStorage();
  st.setItem('xiloSort', 'recent');
  const f = mockFetch([[/big/, { status: 200, body: 'x'.repeat(500) }], [/./, { status: 200, body: 1 }]]);
  const h = createHttp({ fetch: f, storage: st, now: c.now, storeMax: 2, storeBytes: 100 });
  await h.getJson('https://api.test/1'); c.t += 1;
  await h.getJson('https://api.test/2'); c.t += 1;
  await h.getJson('https://api.test/3');
  await h.getJson('https://api.test/big');
  assert.equal(st.getItem('xiloHttp:https://api.test/1'), null);
  assert.ok(st.getItem('xiloHttp:https://api.test/2') && st.getItem('xiloHttp:https://api.test/3'));
  assert.equal(st.getItem('xiloHttp:https://api.test/big'), null);
  assert.equal(st.getItem('xiloSort'), 'recent');
});

test('apaga do armazenamento o que já venceu ao iniciar', async () => {
  const c = fakeClock(), st = memStorage();
  st.setItem('xiloHttp:velho', JSON.stringify({ v: 1, x: c.t - 1 }));
  st.setItem('xiloHttp:novo', JSON.stringify({ v: 1, x: c.t + 1000 }));
  st.setItem('outra-coisa', '1');
  createHttp({ fetch: mockFetch([]), storage: st, now: c.now });
  assert.equal(st.getItem('xiloHttp:velho'), null);
  assert.ok(st.getItem('xiloHttp:novo'));
  assert.equal(st.getItem('outra-coisa'), '1');
});
