// Direitos do titular (LGPD, art. 18): baixar os próprios dados e excluir a conta.
// Na exclusão, o que é só da pessoa é apagado; o catálogo compartilhado (dados de livros, usados por todos)
// é anonimizado: nome e id de quem cadastrou, editou ou sugeriu viram ''.

// Campos a limpar num registro do catálogo, numa entrada de history ou de imports.
// Retorna null quando não há nada da pessoa no documento.
export function anonPatch(d, uid) {
  if (!d || !uid) return null;
  const p = {};
  if (d.by === uid) { p.by = ''; p.byName = ''; }
  if (d.from === uid) p.from = '';
  return Object.keys(p).length ? p : null;
}

// Divide operações em lotes (um writeBatch do Firestore aceita até 500)
export function chunks(list, n = 400) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

// Arquivo "Baixar meus dados": tudo o que o app guarda da pessoa, em JSON legível
export function exportData({ user, profile, goal, yg, books, sessions, notes, lists, friends, loans, now = new Date() }) {
  return {
    app: 'Xilo Lib',
    exportedAt: now.toISOString(),
    account: { uid: user.uid, email: user.email || '', name: user.displayName || '' },
    profile: profile ? { name: profile.name || '', photo: profile.photo || '' } : null,
    goals: { weeklyPages: goal, yearlyBooks: yg || {} },
    books: books || [],
    readingSessions: sessions || [],
    notes: notes || {},
    lists: (lists || []).map(l => ({ id: l.id, name: l.name, private: !!l.priv, books: l.books })),
    friends: (friends || []).map(f => ({ uid: f.uid, name: f.name || '' })),
    loans: loans || [],
  };
}

export const CONFIRM_WORD = 'EXCLUIR';
export const confirmOk = s => String(s || '').trim().toUpperCase() === CONFIRM_WORD;
