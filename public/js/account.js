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
export function exportData({ user, profile, links, goal, yg, books, sessions, notes, lists, friends, loans, blocked, reports, devices, now = new Date() }) {
  return {
    app: 'Xilo Lib',
    exportedAt: now.toISOString(),
    account: { uid: user.uid, email: user.email || '', name: user.displayName || '' },
    profile: profile ? { name: profile.name || '', photo: profile.photo || '', bio: profile.bio || '', links: links || {} } : null,
    goals: { weeklyPages: goal, yearlyBooks: yg || {} },
    books: books || [],
    readingSessions: sessions || [],
    notes: notes || {},
    lists: (lists || []).map(l => ({ id: l.id, name: l.name, private: !!l.priv, books: l.books })),
    friends: (friends || []).map(f => ({ uid: f.uid, name: f.name || '' })),
    loans: loans || [],
    blocked: (blocked || []).map(b => ({ uid: b.uid, name: b.name || '' })),
    reportsSent: (reports || []).map(r => ({ kind: r.kind, target: r.target, name: r.name || '', reason: r.reason, text: r.text || '', at: r.at })),
    // Aparelhos com notificações ligadas: só o nome e a data (o código de envio não tem utilidade fora do app)
    pushDevices: (devices || []).map(d => ({ label: d.label || '', at: d.at || null })),
  };
}

export const CONFIRM_WORD = 'EXCLUIR';
export const confirmOk = s => String(s || '').trim().toUpperCase() === CONFIRM_WORD;

// ---------- Entrar com e-mail e senha ----------
export const PW_MIN = 6;
export const emailOk = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());

// Confere o formulário antes de chamar o Firebase; devolve a mensagem (texto em português, traduzido no app) ou ''
export function checkAuthForm(mode, { name = '', email = '', pw = '' } = {}) {
  if (!emailOk(email)) return 'E-mail inválido.';
  if (mode === 'reset') return '';
  if (mode === 'up' && !String(name).trim()) return 'Digite seu nome.';
  if (String(pw).length < PW_MIN) return mode === 'up' ? 'A senha precisa de pelo menos 6 caracteres.' : 'Digite sua senha.';
  return '';
}

// Erro do Firebase Auth -> mensagem para a pessoa
export function authMsg(code) {
  switch (code) {
    case 'auth/invalid-credential': case 'auth/wrong-password': case 'auth/user-not-found': case 'auth/invalid-login-credentials':
      return 'E-mail ou senha incorretos.';
    case 'auth/email-already-in-use': return 'Já existe uma conta com esse e-mail. Entre, ou use "Esqueci a senha".';
    case 'auth/weak-password': return 'A senha precisa de pelo menos 6 caracteres.';
    case 'auth/invalid-email': return 'E-mail inválido.';
    case 'auth/too-many-requests': return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
    case 'auth/network-request-failed': return 'Sem conexão. Verifique a internet.';
    case 'auth/user-disabled': return 'Esta conta foi desativada.';
    case 'auth/operation-not-allowed': return 'Entrar com e-mail não está ativado.';
    default: return 'Não foi possível entrar. Tente de novo.';
  }
}
