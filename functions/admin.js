// Painel admin: contas os números e monta as listas a partir do que o servidor leu (sem Firebase aqui:
// funções puras, testadas em tests/admin.test.js). Quem lê o Firebase é adminData em index.js.
const DAY = 86400000;
const ms = s => { const t = s ? Date.parse(s) : NaN; return Number.isFinite(t) ? t : 0; };
const clip = (s, n) => String(s ?? '').slice(0, n);

/**
 * Pessoas do Firebase Authentication com o nome do perfil e quantos livros têm.
 * users: [{ uid, email, emailVerified, disabled, metadata: { creationTime, lastSignInTime, lastRefreshTime } }]
 * names: Map uid → nome; books: Map uid → { n, out } (livros e livros fora do catálogo).
 * Volta da mais nova para a mais antiga.
 */
export function peopleList(users, names, books) {
  return users.map(u => {
    const m = u.metadata || {}, b = books.get(u.uid) || { n: 0, out: 0 };
    return {
      uid: u.uid, name: clip(names.get(u.uid) || u.displayName || '', 80), email: clip(u.email || '', 200),
      verified: !!u.emailVerified, disabled: !!u.disabled,
      created: ms(m.creationTime), last: Math.max(ms(m.lastSignInTime), ms(m.lastRefreshTime)),
      books: b.n, out: b.out,
    };
  }).sort((a, b) => b.created - a.created);
}

/** Números da visão geral das pessoas. */
export function peopleStats(people, now = Date.now()) {
  const since = d => now - d * DAY;
  return {
    users: people.length,
    unverified: people.filter(p => !p.verified).length,
    new7: people.filter(p => p.created >= since(7)).length,
    new30: people.filter(p => p.created >= since(30)).length,
    active7: people.filter(p => p.last >= since(7)).length,
    active30: people.filter(p => p.last >= since(30)).length,
    withBooks: people.filter(p => p.books > 0).length,
  };
}

/** Conta os livros de cada pessoa a partir das cópias (users/{uid}/books/{id}): [{ uid, cid }]. */
export function booksByUser(copies) {
  const m = new Map();
  for (const { uid, cid } of copies) {
    if (!uid) continue;
    const x = m.get(uid) || { n: 0, out: 0 };
    x.n++; if (!cid) x.out++;
    m.set(uid, x);
  }
  return m;
}

/** Registro do catálogo como item de lista (sem a capa, que pode ser uma imagem de até 300 KB). */
export const recItem = (id, c = {}) => ({ id, title: clip(c.title, 300), author: clip(c.author, 200), isbn: clip(c.isbn, 20), at: +c.at || 0, byName: clip(c.byName, 80) });

/** Separa os registros sem capa e sem ISBN; a lista vem dos mais recentes para os mais antigos, até max de cada. */
export function catalogGaps(recs, max = 300) {
  const by = (a, b) => b.at - a.at || a.title.localeCompare(b.title, 'pt');
  const noCover = recs.filter(r => !r.hasCover).map(r => r.item).sort(by);
  const noIsbn = recs.filter(r => !r.item.isbn).map(r => r.item).sort(by);
  return { total: recs.length, noCover: noCover.length, noIsbn: noIsbn.length, noCoverList: noCover.slice(0, max), noIsbnList: noIsbn.slice(0, max) };
}
