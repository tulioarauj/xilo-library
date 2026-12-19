// Painel admin (Configurações › Admin › Painel admin): só para quem tem admins/{uid}.
// Números, pessoas e catálogo vêm do servidor (functions/index.js, adminData), que confere o admin de novo.
// Denúncias e importações o app lê direto: as regras do Firestore só deixam admins lerem.
// Aqui ficam as funções puras e o HTML das telas; o estado e as gravações ficam em app.js.
import { REASONS } from './safety.js';

const DAY = 86400000;

/** Registro de uma importação do Goodreads (importLog/{id}), no formato que as regras aceitam. */
export function importLog({ by, byName = '', n, lists = 0, at = Date.now() }) {
  return { by, byName: String(byName || '').slice(0, 80), n: Math.max(1, Math.min(20000, Math.round(+n) || 1)), lists: Math.max(0, Math.min(1000, Math.round(+lists) || 0)), at };
}

/** "hoje", "ontem", "há 3 dias", "há 2 meses"… (0 = nunca) */
export function ago(t, now = Date.now()) {
  if (!t) return 'nunca';
  const d = Math.floor((now - t) / DAY);
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d < 31) return `há ${d} dias`;
  const m = Math.floor(d / 30.4);
  if (m < 12) return m === 1 ? 'há 1 mês' : `há ${m} meses`;
  const y = Math.floor(d / 365);
  return y === 1 ? 'há 1 ano' : `há ${y} anos`;
}
export const day = t => (t ? new Date(t).toLocaleDateString('pt-BR') : '');

const nz = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Pessoas filtradas pela busca (nome ou e-mail) e, em 'new', só as que entraram nos últimos 30 dias. */
export function filterPeople(people, q = '', mode = 'all', now = Date.now()) {
  const t = nz(q).trim();
  return (people || []).filter(p => (mode !== 'new' || p.created >= now - 30 * DAY) && (!t || nz(p.name + ' ' + p.email).includes(t)));
}

/** Itens de catálogo filtrados por título, autor ou ISBN. */
export const filterRecs = (list, q = '') => { const t = nz(q).trim(); return (list || []).filter(r => !t || nz(r.title + ' ' + r.author + ' ' + r.isbn).includes(t)); };

/** Texto do motivo de uma denúncia. */
export const reasonText = (kind, r) => ((REASONS[kind] || []).find(([k]) => k === r) || [, r])[1];

/** Nome legível de uma entrada do histórico do catálogo. */
export const HIST_KIND = { create: 'Cadastro', edit: 'Edição', complement: 'Complemento', approve: 'Correção aprovada' };

// Campos que o admin edita direto num registro do catálogo
export const REC_FIELDS = [['title', 'Título', 300], ['author', 'Autor', 200], ['isbn', 'ISBN', 13], ['pages', 'Páginas', 6], ['cover', 'Capa (link da imagem)', 2000]];

/** Mudanças do formulário de edição em relação ao registro (só o que mudou de verdade). Devolve null se algo for inválido. */
export function recChanges(c, f) {
  const ch = {};
  const title = String(f.title ?? '').trim(), author = String(f.author ?? '').trim(), isbn = String(f.isbn ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();
  const pages = Math.round(+f.pages) || 0, cover = String(f.cover ?? '').trim();
  if (!title || title.length > 300 || author.length > 200 || pages < 0 || pages > 20000) return null;
  if (isbn && isbn.length !== 13 && isbn.length !== 10) return null;
  if (cover && !cover.startsWith('data:') && !/^https?:\/\/[^"'<>\s]{1,1990}$/.test(cover)) return null;
  if (title !== (c.title || '')) ch.title = title;
  if (author !== (c.author || '')) ch.author = author;
  if (isbn !== (c.isbn || '')) ch.isbn = isbn;
  if (pages !== (c.pages || 0)) ch.pages = pages;
  // Capa guardada como imagem (data:) aparece com o campo vazio: vazio mantém a imagem
  if (cover !== (c.cover || '') && !(!cover && String(c.cover || '').startsWith('data:'))) ch.cover = cover;
  return ch;
}

// ---------- Telas ----------
// h: { esc, tr, back } (back = botão de voltar já pronto)
const tile = (h, n, label, go, warn) => `<button class="atile${warn && n ? ' warn' : ''}"${go ? ` data-a="admgo" data-v="${go}"` : ' disabled'}><b>${n ?? '–'}</b><span>${label}</span></button>`;
const seg = (opts, cur, a) => `<div class="seg" style="margin:0 0 12px">${opts.map(([v, t]) => `<button data-a="${a}" data-v="${v}" class="${v === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const search = (h, a, val, ph) => `<input data-a="${a}" value="${h.esc(val)}" placeholder="${ph}" autocomplete="off" style="margin:0 0 10px">`;
const loading = (A, h) => (A.err ? `<p class="ba">${h.esc(A.err)}</p><button class="btn ghost" data-a="admload">Tentar de novo</button>` : '<p class="ba">Carregando…</p>');
const more = (n, shown) => (n > shown ? `<p class="ba" style="text-align:center;margin:10px 0">Mostrando ${shown} de ${n}. Use a busca para achar os outros.</p>` : '');

function home(A, h) {
  const s = A.data?.stats;
  const at = A.data ? `<p class="ba" style="margin:-4px 0 12px">Atualizado ${new Date(A.data.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · <button class="lnk" data-a="admload">Atualizar</button></p>` : '';
  const grid = s ? `
  <h3 class="sth">Pessoas</h3><div class="agrid">
    ${tile(h, s.users, 'cadastradas', 'people')}${tile(h, s.new7, 'novas em 7 dias', 'new')}${tile(h, s.active7, 'ativas em 7 dias', 'people')}${tile(h, s.active30, 'ativas em 30 dias', 'people')}
  </div>
  <h3 class="sth">Livros</h3><div class="agrid">
    ${tile(h, s.catalog, 'no catálogo', 'search')}${tile(h, s.noCover, 'sem capa', 'cover', 1)}${tile(h, s.noIsbn, 'sem ISBN', 'isbn', 1)}${tile(h, s.books, 'nas bibliotecas')}${tile(h, s.out, 'fora do catálogo', 'tools', 1)}${tile(h, s.imports30, 'importações em 30 dias', 'imports')}
  </div>
  <h3 class="sth">Moderação</h3><div class="agrid">
    ${tile(h, s.reports, 'denúncias abertas', 'reports', 1)}${tile(h, s.edits, 'correções pendentes', 'edits', 1)}
  </div>` : loading(A, h);
  const PART = { auth: 'contas (Authentication)', profiles: 'perfis', books: 'bibliotecas', catalog: 'catálogo', nocover: 'catálogo sem capa', reports: 'denúncias', edits: 'correções', imports: 'importações' };
  const warn = A.data?.warn?.length ? `<p class="ba" style="margin:0 0 12px;color:#c0392b">Não consegui ler: ${A.data.warn.map(w => `${PART[w.part] || h.esc(w.part)} (${h.esc(w.msg)})`).join('; ')}.${A.data.noAuth ? ' As pessoas aparecem pelos perfis, sem e-mail nem datas.' : ''}</p>` : '';
  return `${at}${warn}${grid}
  <h3 class="sth">Seções</h3>
  ${['people:Pessoas', 'cover:Livros sem capa ou sem ISBN', 'search:Buscar no catálogo', 'reports:Denúncias', 'imports:Importações do Goodreads', 'tools:Ferramentas'].map(x => { const [v, t] = x.split(':'); return `<button class="mrow" data-a="admgo" data-v="${v}"><span>${t}</span><i>›</i></button>`; }).join('')}`;
}

function people(A, h) {
  if (!A.data) return loading(A, h);
  const L = filterPeople(A.data.people, A.pq, A.pmode), shown = L.slice(0, 100), now = Date.now();
  const row = p => `<div class="arow"><div class="bt">${h.esc(p.name || '(sem nome)')}${p.created >= now - 7 * DAY ? ' <span class="abadge">nova</span>' : ''}${p.verified ? '' : ' <span class="abadge mute">e-mail não confirmado</span>'}${p.disabled ? ' <span class="abadge mute">desativada</span>' : ''}</div>
    <div class="ba">${h.esc(p.email)}</div>
    <div class="ba">${p.created ? `Entrou em ${day(p.created)} · último acesso ${ago(p.last, now)} · ` : ''}${p.books === 1 ? '1 livro' : `${p.books} livros`}${p.out ? ` (${p.out} fora do catálogo)` : ''}</div></div>`;
  return `${seg([['new', `Novas em 30 dias (${filterPeople(A.data.people, '', 'new', now).length})`], ['all', `Todas (${A.data.people.length})`]], A.pmode, 'admpm')}
  ${search(h, 'admpq', A.pq, 'Buscar por nome ou e-mail')}
  ${L.length ? shown.map(row).join('') + more(L.length, shown.length) : '<p class="empty">Ninguém por aqui.</p>'}`;
}

function books(A, h) {
  const opts = [['cover', `Sem capa${A.data ? ` (${A.data.stats.noCover})` : ''}`], ['isbn', `Sem ISBN${A.data ? ` (${A.data.stats.noIsbn})` : ''}`], ['search', 'Buscar']];
  if (A.view === 'search') {
    const R = A.cres;
    return `${seg(opts, 'search', 'admgo')}${search(h, 'admcq', A.cq, 'Título, autor ou ISBN')}
    ${R === null ? '<p class="ba">Digite pelo menos 3 letras.</p>' : R === 'busy' ? '<p class="ba">Buscando…</p>' : R.length ? R.map(r => recRow(h, r)).join('') : '<p class="empty">Nada encontrado no catálogo.</p>'}`;
  }
  if (!A.data) return seg(opts, A.view, 'admgo') + loading(A, h);
  const list = A.view === 'cover' ? A.data.noCover : A.data.noIsbn, n = A.view === 'cover' ? A.data.stats.noCover : A.data.stats.noIsbn;
  const L = filterRecs(list, A.bq), shown = L.slice(0, 100);
  return `${seg(opts, A.view, 'admgo')}
  ${A.view === 'cover' ? `<button class="btn ghost" data-a="ncvopen">Buscar capas nas fontes</button><p class="ba" style="margin:4px 0 12px">Abre <i>Catálogo sem capa</i>, que procura as capas sozinho e aceita colar o link de uma imagem.</p>` : '<p class="ba" style="margin:0 0 12px">Toque num livro para ver o registro e preencher o ISBN.</p>'}
  ${search(h, 'admbq', A.bq, 'Filtrar por título ou autor')}
  ${L.length ? shown.map(r => recRow(h, r)).join('') + more(L.length, shown.length) + (n > list.length ? `<p class="ba tc">O servidor mandou os ${list.length} mais recentes de ${n}.</p>` : '') : `<p class="empty">${A.view === 'cover' ? 'Todos os livros do catálogo têm capa.' : 'Todos os livros do catálogo têm ISBN.'}</p>`}`;
}
const recRow = (h, r) => `<button class="mrow" data-a="admrec" data-id="${h.esc(r.id)}"><span><span class="bt" style="display:block">${h.esc(r.title)}</span><span class="ba" style="display:block;font-weight:500">${h.esc(r.author)}${r.isbn ? ' · ISBN ' + h.esc(r.isbn) : ''}${r.at ? ' · ' + day(r.at) : ''}</span></span><i>›</i></button>`;

function rec(A, h) {
  const R = A.rec;
  if (!R || !R.c) return R && R.err ? `<p class="ba">${h.esc(R.err)}</p>` : '<p class="ba">Carregando…</p>';
  const c = R.c, f = R.form;
  const info = [c.pub, c.pyear, c.lang, c.ed].filter(Boolean).map(h.esc).join(' · ');
  const hist = R.hist === null ? '<p class="ba">Carregando…</p>' : R.hist.length ? R.hist.map(x => `<div class="arow"><div class="bt">${HIST_KIND[x.kind] || h.esc(x.kind)} · v${+x.v || 0}</div><div class="ba">${h.esc(x.byName || 'sem nome')} · ${day(x.at)}${Object.keys(x.changes || {}).length ? ' · ' + Object.keys(x.changes).map(h.esc).join(', ') : ''}</div></div>`).join('') : '<p class="ba">Sem histórico.</p>';
  const copies = R.copies == null ? 'contando…' : R.copies === 1 ? '1 pessoa tem este livro' : `${R.copies} pessoas têm este livro`;
  const del = R.copies === 0 ? `<button class="mrow red" data-a="admdel"><span>${R.arm ? 'Toque de novo para apagar do catálogo' : 'Apagar do catálogo'}</span></button>` : R.copies ? '<p class="ba" style="margin:12px 0 0">Só dá para apagar um registro que ninguém tem na biblioteca.</p>' : '';
  const img = c.cover ? `<img src="${h.esc(c.cover)}" alt="">` : '<div class="acov0"></div>';
  // Botão redondo na capa: procura a capa grande pelo ISBN (servidor, refreshCover). Só com ISBN.
  const cov = c.isbn ? `<div class="acov">${img}<button class="acovb${R.cbusy ? ' busy' : ''}" data-a="admcov" aria-label="${R.cbusy ? 'Procurando a capa…' : 'Atualizar capa pelo ISBN'}"${R.cbusy ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></button><span>${R.cbusy ? 'Procurando…' : 'Atualizar pelo ISBN'}</span></div>` : `<div class="acov">${img}</div>`;
  return `<div style="display:flex;gap:22px;align-items:flex-start;margin:0 0 10px">${cov}
    <div><div class="bt" style="font-size:16px">${h.esc(c.title)}</div><div class="ba">${h.esc(c.author)}</div><div class="ba">${c.isbn ? 'ISBN ' + h.esc(c.isbn) : '<b>Sem ISBN</b>'}${c.pages ? ` · ${+c.pages} páginas` : ''}</div>${info ? `<div class="ba">${info}</div>` : ''}
    <div class="ba">Cadastrado por ${h.esc(c.byName || 'sem dono')} em ${day(c.at)} · versão ${+c.v || 0} · ${copies}</div></div></div>
  <h3 class="sth">Editar</h3>
  ${REC_FIELDS.map(([k, t, n]) => `<label for="admf-${k}">${t}</label><input id="admf-${k}" data-a="admf" data-k="${k}" value="${h.esc(f[k] ?? '')}" maxlength="${n}"${k === 'pages' || k === 'isbn' ? ' inputmode="numeric"' : ''}${k === 'cover' && String(c.cover || '').startsWith('data:') ? ' placeholder="Imagem guardada no registro (cole um link para trocar)"' : ''}>`).join('')}
  <p class="ba" style="margin:6px 0 10px">A mudança vale para todos que têm o livro e fica no histórico.</p>
  <button class="btn" data-a="admsave"${R.busy ? ' disabled' : ''}>${R.busy ? 'Salvando…' : 'Salvar'}</button>
  <h3 class="sth">Histórico</h3>${hist}
  ${del}`;
}

function reports(A, h) {
  const L = A.reports;
  if (L === null) return '<p class="ba">Carregando…</p>';
  if (!L.length) return '<p class="empty">Nenhuma denúncia aberta.</p>';
  return `<p class="ba" style="margin:-4px 0 8px">Resolver apaga a denúncia. Para agir sobre a conta denunciada, use o console do Firebase.</p>` + L.map(r => `<div class="arow">
    <div class="bt">${r.kind === 'book' ? 'Livro' : 'Pessoa'}: ${h.esc(r.name || r.target)}</div>
    <div class="ba"><b>${h.esc(reasonText(r.kind, r.reason))}</b>${r.text ? ' · “' + h.esc(r.text) + '”' : ''}</div>
    <div class="ba">Por ${h.esc(r.byName || r.by)} · ${day(r.at)}</div>
    <div style="display:flex;gap:8px;margin-top:8px">${r.kind === 'book' ? `<button class="sb" data-a="admrec" data-id="${h.esc(r.target)}">Ver livro</button>` : ''}<button class="sb pr" data-a="admres" data-id="${h.esc(r.id)}">${A.arm === r.id ? 'Confirmar' : 'Resolver'}</button></div></div>`).join('');
}

function imports(A, h) {
  const L = A.imports;
  if (L === null) return '<p class="ba">Carregando…</p>';
  const push = '<p class="ba" style="margin:-4px 0 8px">Você recebe uma notificação a cada importação se as notificações estiverem ligadas neste aparelho (Configurações › Notificações).</p>';
  return push + (L.length ? L.map(x => `<div class="arow"><div class="bt">${h.esc(x.byName || 'Sem nome')}</div><div class="ba">${x.n === 1 ? '1 livro' : `${x.n} livros`}${x.lists ? ` · ${x.lists === 1 ? '1 estante' : `${x.lists} estantes`}` : ''} · ${day(x.at)} (${ago(x.at)})</div></div>`).join('') : '<p class="empty">Nenhuma importação ainda.</p>');
}

function tools(A, h, x) {
  return `<button class="mrow" data-a="kwall"><span>Atualizar busca do catálogo</span></button>
  <button class="mrow" data-a="ncvopen"><span>Catálogo sem capa</span><i>›</i></button>
  <button class="mrow" data-a="admlink"${x.linking ? ' disabled' : ''}><span>${x.linking ? 'Ligando…' : 'Ligar livros fora do catálogo'}</span>${A.data ? `<em>${A.data.stats.out}</em>` : ''}</button>
  <p class="ba" style="margin:4px 0 0">Livros de qualquer pessoa que ficaram fora do catálogo entram nele (pelo servidor).</p>`;
}

const TITLES = { home: 'Painel admin', people: 'Pessoas', cover: 'Livros', isbn: 'Livros', search: 'Livros', rec: 'Registro do catálogo', reports: 'Denúncias', imports: 'Importações do Goodreads', tools: 'Ferramentas' };

/** HTML da folha do painel. A: estado do painel (app.js); x: { linking } */
export function adminSheet(A, h, x = {}) {
  const v = A.view, body = { home, people, cover: books, isbn: books, search: books, rec, reports, imports, tools }[v] || home;
  const back = v === 'home' ? h.back : `<button class="lnk" style="margin:0 0 10px" data-a="admback">‹ ${v === 'rec' && A.recFrom !== 'home' ? TITLES[A.recFrom] || 'Voltar' : 'Painel admin'}</button>`;
  return `<div class="sh" data-a="close"><div>${back}<h2>${TITLES[v] || 'Painel admin'}</h2>${body(A, h, x)}</div></div>`;
}
