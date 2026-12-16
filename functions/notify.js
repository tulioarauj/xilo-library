// Que push cada evento gera (sem Firebase aqui: funções puras, testadas em tests/notify.test.js).
// O toque na notificação abre o app no sino (?notif=1), onde ficam pedidos, amizades aceitas, empréstimos e correções.
const LINK = '/?notif=1';
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const who = s => clip(s, 40) || 'Alguém';
const book = s => (clip(s, 60) ? `“${clip(s, 60)}”` : 'um livro');

/** Pedido de amizade criado: avisa quem recebeu. */
export function requestPush(r) {
  if (!r?.to || !r.from || r.to === r.from) return null;
  return { to: r.to, tag: `req_${r.from}`, title: 'Pedido de amizade', body: `${who(r.fromName)} quer ser seu amigo no Xilo.`, link: LINK };
}

/** Amizade aceita: o documento users/{quem pediu}/friends/{quem aceitou} nasce com acc: 1. Avisa quem pediu. */
export function acceptedPush(owner, friendId, f) {
  if (!f || f.acc !== 1 || !owner || !friendId || owner === friendId) return null;
  return { to: owner, tag: `acc_${friendId}`, title: 'Pedido aceito', body: `${who(f.name)} aceitou seu pedido de amizade.`, link: LINK };
}

/** Empréstimo registrado pelo dono: avisa quem pegou emprestado. */
export function loanPush(l) {
  if (!l?.borrower || !l.owner || l.borrower === l.owner) return null;
  return { to: l.borrower, tag: `loan_${l.owner}_${l.bookId ?? ''}`, title: 'Livro emprestado', body: `${who(l.ownerName)} registrou que emprestou ${book(l.title)} para você.`, link: LINK };
}

/** Correção sugerida no catálogo (nova ou alterada): avisa quem cadastrou o livro. Apagar não avisa. */
export function editPush(before, after) {
  if (!after?.owner || !after.by || after.owner === after.by) return null;
  if (before && before.at === after.at) return null; // nada novo (ex.: reentrega do evento)
  return { to: after.owner, tag: `edit_${after.cid ?? ''}_${after.by}`, title: 'Correção sugerida', body: `${who(after.byName)} sugeriu uma correção em ${book(after.title)}.`, link: LINK };
}

/** Importação do Goodreads (importLog/{id}): avisa cada admin, menos quem importou. O toque abre o painel admin. */
export function importPush(log, admin) {
  if (!log?.by || !admin || log.by === admin) return null;
  const n = Math.max(0, Math.round(+log.n) || 0);
  return { to: admin, tag: `imp_${log.by}`, title: 'Importação do Goodreads', body: `${who(log.byName)} importou ${n === 1 ? '1 livro' : `${n} livros`} do Goodreads.`, link: '/?admin=imp' };
}
