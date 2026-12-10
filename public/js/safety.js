// Segurança entre usuários: denúncias e bloqueios (exigências da Play Store para conteúdo de usuários).
// Denúncia: reports/{quem}_{tipo}_{alvo}, uma por pessoa e alvo; só admins leem (Firebase console).
// Bloqueio: users/{uid}/blocked/{alvo}; desfaz a amizade, apaga pedidos e impede novos (firestore.rules).

export const REPORT_TEXT_MAX = 500;

// Motivos por tipo de alvo (texto em português, traduzido no app)
export const REASONS = {
  user: [
    ['offensive', 'Nome, foto ou bio ofensivos'],
    ['harass', 'Assédio ou spam'],
    ['fake', 'Está se passando por outra pessoa'],
    ['other', 'Outro motivo'],
  ],
  book: [
    ['offensive', 'Capa ou descrição imprópria'],
    ['spam', 'Spam ou propaganda'],
    ['other', 'Outro motivo'],
  ],
};

export const reasonOk = (kind, r) => !!(REASONS[kind] && REASONS[kind].some(([k]) => k === r));
export const reportId = (by, kind, target) => `${by}_${kind}_${target}`;

// Monta o documento da denúncia; devolve null quando falta algo (o botão de enviar fica desligado)
export function reportDoc({ by, kind, target, name = '', reason, text = '', at = Date.now() }) {
  if (!by || !target || by === target || !reasonOk(kind, reason)) return null;
  const t = String(text || '').trim().slice(0, REPORT_TEXT_MAX);
  if (reason === 'other' && !t) return null;
  return { by, kind, target: String(target), name: String(name || '').slice(0, 300), reason, text: t, at };
}

// Tira da lista as pessoas bloqueadas (busca de pessoas, pedidos)
export const notBlocked = (list, blocked, key = 'uid') => {
  const b = new Set((blocked || []).map(x => x.uid));
  return (list || []).filter(p => !b.has(p[key]));
};

// Listas locais de pedidos e amigos: o listener do Firestore pode entregar o mesmo item antes da gravação terminar,
// então acrescentar sempre substitui o que já existe com a mesma chave (pedido = de+para; amigo = uid), sem duplicar.
export const reqKey = r => r.from + '_' + r.to;
export const upsertReq = (list, r) => [...(list || []).filter(x => reqKey(x) !== reqKey(r)), r];
export const upsertFriend = (list, f) => [...(list || []).filter(x => x.uid !== f.uid), f];
