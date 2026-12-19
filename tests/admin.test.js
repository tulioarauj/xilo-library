import { test } from 'node:test';
import assert from 'node:assert/strict';
import { booksByUser, catalogGaps, peopleList, peopleStats, recItem } from '../functions/admin.js';
import { importPush } from '../functions/notify.js';
import { adminSheet, ago, filterPeople, filterRecs, importLog, reasonText, recChanges } from '../public/js/admin.js';

const DAY = 86400000, NOW = Date.UTC(2026, 11, 16);
const iso = t => new Date(t).toUTCString();

test('pessoas: nome do perfil, livros e último acesso; mais novas primeiro', () => {
  const users = [
    { uid: 'a', email: 'a@x.com', emailVerified: true, metadata: { creationTime: iso(NOW - 40 * DAY), lastSignInTime: iso(NOW - 20 * DAY), lastRefreshTime: iso(NOW - 2 * DAY) } },
    { uid: 'b', email: 'b@x.com', emailVerified: false, displayName: 'Bia Google', metadata: { creationTime: iso(NOW - 3 * DAY) } },
  ];
  const books = booksByUser([{ uid: 'a', cid: 'c1' }, { uid: 'a', cid: '' }, { uid: 'a' }, { uid: '' }]);
  const P = peopleList(users, new Map([['a', 'Ana']]), books);
  assert.deepEqual(P.map(p => p.uid), ['b', 'a']);
  assert.equal(P[1].name, 'Ana');
  assert.equal(P[0].name, 'Bia Google');
  assert.equal(P[1].books, 3);
  assert.equal(P[1].out, 2);
  assert.equal(P[1].last, NOW - 2 * DAY);
  assert.equal(P[0].last, 0);
  const s = peopleStats(P, NOW);
  assert.deepEqual(s, { users: 2, unverified: 1, new7: 1, new30: 1, active7: 1, active30: 1, withBooks: 1 });
});

test('catálogo: sem capa e sem ISBN, do mais recente ao mais antigo', () => {
  const recs = [
    { item: recItem('1', { title: 'B', author: 'x', isbn: '9788535914849', at: 5 }), hasCover: false },
    { item: recItem('2', { title: 'A', author: 'y', at: 9 }), hasCover: true },
    { item: recItem('3', { title: 'C', author: 'z', at: 7 }), hasCover: false },
  ];
  const g = catalogGaps(recs, 1);
  assert.equal(g.total, 3);
  assert.equal(g.noCover, 2);
  assert.equal(g.noIsbn, 2);
  assert.deepEqual(g.noCoverList.map(r => r.id), ['3']);
  assert.deepEqual(catalogGaps(recs).noIsbnList.map(r => r.id), ['2', '3']);
  assert.equal(recItem('x', { cover: 'data:...' }).cover, undefined);
});

test('importação avisa cada admin, menos quem importou', () => {
  const n = importPush({ by: 'ana', byName: 'Ana', n: 120 }, 'tulio');
  assert.equal(n.to, 'tulio');
  assert.equal(n.body, 'Ana importou 120 livros do Goodreads.');
  assert.equal(n.link, '/?admin=imp');
  assert.equal(importPush({ by: 'ana', n: 1 }, 'tulio').body, 'Alguém importou 1 livro do Goodreads.');
  assert.equal(importPush({ by: 'tulio', n: 3 }, 'tulio'), null);
  assert.equal(importPush(undefined, 'tulio'), null);
});

test('registro da importação no formato das regras', () => {
  assert.deepEqual(importLog({ by: 'ana', byName: 'Ana', n: 12, lists: 2, at: 7 }), { by: 'ana', byName: 'Ana', n: 12, lists: 2, at: 7 });
  const r = importLog({ by: 'ana', byName: 'x'.repeat(200), n: 99999, lists: -3 });
  assert.equal(r.byName.length, 80);
  assert.equal(r.n, 20000);
  assert.equal(r.lists, 0);
  assert.equal(typeof r.at, 'number');
});

test('datas relativas', () => {
  assert.equal(ago(0, NOW), 'nunca');
  assert.equal(ago(NOW - 1000, NOW), 'hoje');
  assert.equal(ago(NOW - DAY, NOW), 'ontem');
  assert.equal(ago(NOW - 5 * DAY, NOW), 'há 5 dias');
  assert.equal(ago(NOW - 65 * DAY, NOW), 'há 2 meses');
  assert.equal(ago(NOW - 400 * DAY, NOW), 'há 1 ano');
});

test('filtros de pessoas e de livros', () => {
  const P = [{ name: 'José Lima', email: 'jl@x.com', created: NOW - 2 * DAY }, { name: 'Ana', email: 'ana@y.com', created: NOW - 90 * DAY }];
  assert.equal(filterPeople(P, 'jose', 'all', NOW).length, 1);
  assert.equal(filterPeople(P, 'Y.COM', 'all', NOW)[0].name, 'Ana');
  assert.equal(filterPeople(P, '', 'new', NOW).length, 1);
  assert.equal(filterRecs([{ title: 'Ação', author: 'b', isbn: '' }], 'acao').length, 1);
});

test('edição de registro: só o que mudou, e recusa o inválido', () => {
  const c = { title: 'Dom', author: 'Machado', isbn: '', pages: 200, cover: 'data:image/jpeg;base64,xx' };
  const f = { title: 'Dom Casmurro', author: 'Machado', isbn: '978-85-359-1484-9', pages: '200', cover: '' };
  assert.deepEqual(recChanges(c, f), { title: 'Dom Casmurro', isbn: '9788535914849' });
  assert.equal(recChanges(c, { ...f, title: ' ' }), null);
  assert.equal(recChanges(c, { ...f, isbn: '123' }), null);
  assert.equal(recChanges(c, { ...f, cover: 'javascript:alert(1)' }), null);
  assert.deepEqual(recChanges({ ...c, cover: 'https://a/b.jpg' }, { ...f, cover: '' }).cover, '');
});

test('motivo da denúncia e telas do painel escapam o texto', () => {
  assert.equal(reasonText('user', 'fake'), 'Está se passando por outra pessoa');
  assert.equal(reasonText('book', 'zzz'), 'zzz');
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const h = { esc, tr: s => s, back: '' };
  const A = { view: 'reports', reports: [{ id: 'r1', kind: 'user', target: 'u', name: '<b>x</b>', reason: 'other', text: '"oi"', by: 'a', byName: 'Ana', at: NOW }], arm: null };
  const html = adminSheet(A, h);
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(!html.includes('<b>x</b>'));
  const home = adminSheet({ view: 'home', data: { at: NOW, stats: { users: 3, new7: 1, active7: 2, active30: 3, catalog: 10, noCover: 2, noIsbn: 0, books: 30, out: 1, imports30: 1, reports: 0, edits: 0 } } }, h);
  assert.ok(home.includes('<b>3</b><span>cadastradas</span>'));
  for (const view of ['people', 'cover', 'isbn', 'search', 'imports', 'tools', 'rec'])
    assert.equal(typeof adminSheet({ view, data: { at: NOW, stats: { noCover: 0, noIsbn: 0, out: 0 }, people: [], noCover: [], noIsbn: [] }, cres: null, imports: [], rec: null, pq: '', bq: '', cq: '' }, h), 'string');
});

test('painel mostra o que o servidor não conseguiu ler', () => {
  const h = { esc: s => String(s), tr: s => s, back: '' };
  const html = adminSheet({ view: 'home', data: { at: NOW, noAuth: true, warn: [{ part: 'auth', msg: 'insufficient-permission' }], stats: { users: 2, reports: null } } }, h);
  assert.ok(html.includes('Não consegui ler: contas (Authentication) (insufficient-permission)'));
  assert.ok(html.includes('sem e-mail nem datas'));
  assert.ok(html.includes('<b>–</b><span>denúncias abertas</span>'));
  const ppl = adminSheet({ view: 'people', pmode: 'all', pq: '', data: { people: [{ uid: 'a', name: 'Ana', email: '', created: 0, last: 0, books: 2, out: 0, verified: true }] } }, h);
  assert.ok(!ppl.includes('Entrou em'));
});

test('registro do catálogo: botão de atualizar a capa pelo ISBN só com ISBN', () => {
  const h = { esc: s => String(s ?? ''), tr: s => s, back: '' };
  const A = c => ({ view: 'rec', recFrom: 'home', rec: { id: 'i1', c: { title: 'T', author: 'A', at: NOW, v: 2, ...c }, form: {}, hist: [], copies: 1 } });
  const com = adminSheet(A({ isbn: '9788535911664' }), h);
  assert.ok(com.includes('data-a="admcov"'));
  assert.ok(com.includes('aria-label="Atualizar capa pelo ISBN"'));
  assert.ok(com.includes('Atualizar pelo ISBN'));
  assert.ok(!adminSheet(A({ isbn: '' }), h).includes('data-a="admcov"'));
  const busy = A({ isbn: '9788535911664' }); busy.rec.cbusy = true;
  const b = adminSheet(busy, h);
  assert.ok(b.includes('Procurando…'));
  assert.ok(b.includes('acovb busy') && b.includes(' disabled'));
});
