// Imagem de um livro para os stories (1080×1920), em quatro estilos, desenhada num canvas.
// Tudo aqui é desenho: a capa chega pronta (imagem decodificada) ou null, e os textos já traduzidos.
// O Instagram cobre o topo (nome e foto) e a base (caixa de resposta) do story: nada importante fica nessas faixas.
export const W = 1080, H = 1920;
export const SAFE = { top: 250, bottom: H - 250, side: 90 };
export const STYLES = ['classico', 'cartao', 'revista', 'card'];
export const STYLE_NAMES = { classico: 'Clássico', cartao: 'Cartão', revista: 'Revista', card: 'Card' };

const GD = '#0f3a29', GOLD = '#e9a93a', GOLD2 = '#f7d27a', CREAM = '#eef3f0', INK = '#17211c', MUTE = '#68736d';
// Fita do status na capa, com as cores do app: azul = quero ler, amarela = lendo, verde = lido (abandonado: sem fita)
export const RIBC = { want: ['#3f7fd6', '#9cc3f5'], reading: ['#e9a93a', '#f7d27a'], read: ['#2f9e6a', '#9fe0bf'] };
const RIB1 = 'M176 0H336V440C336 352 176 352 176 440Z', RIB2 = 'M176 440C176 352 336 352 336 440V408C336 322 176 322 176 408Z';
const FMP = {
  p: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'],
  e: ['M7.5 2h9A2.5 2.5 0 0 1 19 4.5v15a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19.5v-15A2.5 2.5 0 0 1 7.5 2Z', 'M9 7h6M9 11h6M9 15h3'],
  a: ['M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3'],
};
export const FONTS = ['700 66px Literata', '700 50px Literata', '500 36px Inter', '600 36px Inter', '700 26px Inter'];

/** Quebra o texto em até `max` linhas que caibam em maxW; a última ganha reticências se sobrar texto. */
export function wrapLines(measure, text, maxW, max) {
  const words = String(text || '').split(/\s+/).filter(Boolean), out = [];
  let cur = '', i = 0;
  for (; i < words.length; i++) {
    const w = words[i], next = cur ? cur + ' ' + w : w;
    if (measure(next) <= maxW || !cur) { cur = next; continue; }
    out.push(cur); cur = w;
    if (out.length === max) break;
  }
  if (out.length < max && cur) { out.push(cur); cur = ''; i = words.length; }
  const cut = i < words.length || cur;
  let last = out[out.length - 1] || '';
  // Uma palavra só, maior que a linha, também é cortada
  if (cut || measure(last) > maxW) {
    if (cut) last += '…';
    while (last.length > 1 && measure(last) > maxW) last = last.slice(0, last.endsWith('…') ? -2 : -1).trimEnd() + '…';
    out[out.length - 1] = last;
  }
  return out;
}

/** Capa grande para o story: a -L da Open Library; no Google Livros, 800 px de largura (fife=w800) em vez da miniatura de 128 px. */
export const bigCover = u => {
  const s = String(u || '');
  if (/^https?:\/\/books\.google\.com\/books\/content\?/.test(s)) {
    const x = new URL(s.replace(/^http:/, 'https:'));
    x.searchParams.delete('zoom'); x.searchParams.delete('edge'); x.searchParams.set('fife', 'w800');
    return x.href;
  }
  return s.replace(/^(https:\/\/covers\.openlibrary\.org\/b\/(?:id|isbn|olid)\/[^/?#]+)-[SM]\.jpg$/, '$1-L.jpg');
};

/** Capa grande pelo ISBN na Open Library (404 quando não há: default=false). Para livros cuja capa só existe como imagem pequena. */
export const isbnCover = isbn => /^97[89]\d{10}$/.test(String(isbn || '')) ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : '';

/** Caminho da cópia da capa no Storage (o servidor usa o mesmo: functions/cover.js). */
export async function coverKey(u) {
  const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(String(u)));
  return 'covers/' + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** O que vai na imagem: textos prontos e o tipo da fita. */
export function storyData(b, { name, lang, tr }) {
  const st = b.status || 'want', reads = Array.isArray(b.reads) ? b.reads : [];
  let status;
  if (st === 'read') {
    const f = [...reads].reverse().find(r => r && r.f)?.f || '';
    const d = f.length >= 7 ? new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' }).format(new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, 1))
      : f.slice(0, 4);
    status = d ? tr('Lido em {d}', { d }) : tr('Lido');
  } else if (st === 'reading') status = b.pages ? tr('Lendo · página {a} de {b}', { a: b.page || 0, b: b.pages }) : tr('Lendo');
  else if (st === 'dropped') status = tr('Abandonado');
  else status = tr('Quero ler');
  const verb = { read: '{n} leu', reading: '{n} está lendo', dropped: '{n} abandonou' }[st] || '{n} quer ler';
  return {
    title: b.title || '', author: b.author || '', rating: +b.rating || 0, status,
    who: name ? tr(verb, { n: name }) : '', kind: st !== 'dropped' && RIBC[st] ? st : '',
    fmts: Array.isArray(b.fmts) ? b.fmts : [], cover: bigCover(b.cover), on: tr('NO'),
  };
}

// ---------- Desenho ----------
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function bg(c) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#24785a'); g.addColorStop(1, GD); c.fillStyle = g; c.fillRect(0, 0, W, H); }
function logo(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s / 512, s / 512); c.fillStyle = '#1e6a4b'; rr(c, 0, 0, 512, 512, 112); c.fill();
  c.fillStyle = GOLD; c.fill(new Path2D(RIB1)); c.fillStyle = GOLD2; c.fill(new Path2D(RIB2)); c.restore();
}
function ribbon(c, x, y, w, kind) {
  const [a, b] = RIBC[kind], h = w * 440 / 160;
  c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = w * .12; c.shadowOffsetY = w * .05;
  c.translate(x, y); c.scale(w / 160, h / 440); c.translate(-176, 0);
  c.fillStyle = a; c.fill(new Path2D(RIB1)); c.shadowColor = 'transparent'; c.fillStyle = b; c.fill(new Path2D(RIB2)); c.restore();
}
function star(c, cx, cy, r, fill) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r * .45 : r; c.lineTo(cx + d * Math.cos(a), cy + d * Math.sin(a)); }
  c.closePath(); c.fillStyle = fill; c.fill();
}
/** Cinco estrelas a partir de (x, y) = canto de cima; align 'center' usa x como centro. */
function stars(c, n, x, y, size, empty, align = 'center') {
  const gap = size * .18, tot = 5 * size + 4 * gap; let sx = align === 'center' ? x - tot / 2 : x;
  for (let i = 0; i < 5; i++) { star(c, sx + size / 2, y + size / 2, size / 2, i < n ? GOLD : empty); sx += size + gap; }
}
function fmIcon(c, k, x, y, size, on) {
  c.save(); c.translate(x, y); c.scale(size / 24, size / 24); c.globalAlpha = on ? 1 : .28; c.strokeStyle = INK;
  c.lineWidth = 1.8; c.lineCap = 'round'; c.lineJoin = 'round'; for (const p of FMP[k]) c.stroke(new Path2D(p)); c.restore();
}
/** Escreve as linhas a partir do topo (y); devolve o y logo abaixo da última. */
function para(c, lines, x, y, font, color, lh, align = 'center') {
  c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'top';
  lines.forEach((l, i) => c.fillText(l, x, y + i * lh)); return y + lines.length * lh;
}
const fit = (c, font, t, w, max) => { c.font = font; return wrapLines(s => c.measureText(s).width, t, w, max); };
function coverBox(c, img, x, y, w, h, r, shadow, d, frame = 0) {
  // Moldura branca fina (como no Letterboxd): a capa fica dentro, com cantos menores
  if (frame) { c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 60; c.shadowOffsetY = 28; rr(c, x - frame, y - frame, w + 2 * frame, h + 2 * frame, r + frame); c.fillStyle = '#fff'; c.fill(); c.restore(); shadow = false; }
  c.save(); if (shadow) { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 60; c.shadowOffsetY = 28; }
  rr(c, x, y, w, h, r); c.fillStyle = '#ddd'; c.fill(); c.restore();
  c.save(); rr(c, x, y, w, h, r); c.clip();
  if (img) { const s = Math.max(w / img.width, h / img.height); c.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s); }
  else {
    // Sem capa: verde do app com o título
    const g = c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#2b7d5b'); g.addColorStop(1, '#174f38'); c.fillStyle = g; c.fillRect(x, y, w, h);
    const fs = Math.round(w / 10), ls = fit(c, `700 ${fs}px Literata`, d.title, w * .78, 5);
    para(c, ls, x + w / 2, y + h / 2 - ls.length * fs * 1.2 / 2, `700 ${fs}px Literata`, '#fff', fs * 1.2);
  }
  c.restore();
  if (d.kind) { const rw = w * .16; ribbon(c, x + w - w * .12 - rw, y, rw, d.kind); }
}
/** "Xilo Lib" com o logo, centrado em cx (ou alinhado à direita em right). */
function brand(c, y, size, color, { cx, right }) {
  const font = `700 ${size}px Literata`; c.font = font; const tw = c.measureText('Xilo Lib').width, ls = size * 1.2, gap = size * .3;
  const x0 = right != null ? right - tw - gap - ls : cx - (ls + gap + tw) / 2;
  logo(c, x0, y, ls); c.font = font; c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('Xilo Lib', x0 + ls + gap, y + ls / 2 + size * .06);
}
/** Centra um bloco de altura h na área livre do Instagram. */
const centerY = h => Math.max(SAFE.top + 10, Math.round(SAFE.top + (SAFE.bottom - SAFE.top - h) / 2));

// Clássico: capa no centro, assinatura "no Xilo Lib" embaixo (como o Letterboxd)
function classico(c, d, img) {
  bg(c);
  const cw = 500, ch = 750, tl = fit(c, '700 64px Literata', d.title, 880, 2), al = fit(c, '500 38px Inter', d.author, 880, 1);
  const h = (d.who ? 36 + 36 : 0) + ch + 28 + 64 + tl.length * 76 + 12 + 46 + (d.rating ? 36 + 60 : 0) + 34 + 40 + 64 + 120;
  let y = centerY(h);
  if (d.who) y = para(c, [d.who], W / 2, y, '600 36px Inter', 'rgba(255,255,255,.82)', 36) + 36;
  coverBox(c, img, (W - cw) / 2, y + 14, cw, ch, 6, true, d, 14); y += ch + 28 + 64;
  y = para(c, tl, W / 2, y, '700 64px Literata', '#fff', 76) + 12;
  y = para(c, al, W / 2, y, '500 38px Inter', 'rgba(255,255,255,.72)', 46);
  if (d.rating) { stars(c, d.rating, W / 2, y + 36, 60, 'rgba(255,255,255,.18)'); y += 36 + 60; }
  y = para(c, [d.status], W / 2, y + 34, '600 36px Inter', 'rgba(255,255,255,.88)', 40) + 64;
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(340, y + 13); c.lineTo(500, y + 13); c.moveTo(580, y + 13); c.lineTo(740, y + 13); c.stroke();
  para(c, [d.on || 'NO'], W / 2, y, '700 26px Inter', 'rgba(255,255,255,.6)', 26);
  brand(c, y + 50, 48, '#fff', { cx: W / 2 });
}

// Cartão: cartão claro sobre o verde, com o status numa etiqueta
function cartao(c, d, img) {
  bg(c);
  const kw = W - 2 * SAFE.side, cw = 470, ch = 705, inner = kw - 120;
  const tl = fit(c, '700 60px Literata', d.title, inner, 2), al = fit(c, '500 36px Inter', d.author, inner, 1);
  const kh = 64 + (d.who ? 30 + 40 : 0) + ch + 60 + tl.length * 72 + 10 + 44 + (d.rating ? 30 + 58 : 0) + 30 + 62 + 56 + 58 + 56;
  const kx = SAFE.side, ky = centerY(kh);
  c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 50; c.shadowOffsetY = 20; rr(c, kx, ky, kw, kh, 48); c.fillStyle = CREAM; c.fill(); c.restore();
  let y = ky + 64;
  if (d.who) y = para(c, [d.who.toUpperCase()], kx + 64, y, '700 30px Inter', MUTE, 30, 'left') + 40;
  coverBox(c, img, (W - cw) / 2, y, cw, ch, 16, true, d); y += ch + 60;
  y = para(c, tl, W / 2, y, '700 60px Literata', INK, 72) + 10;
  y = para(c, al, W / 2, y, '500 36px Inter', MUTE, 44);
  if (d.rating) { stars(c, d.rating, W / 2, y + 30, 58, '#d9e0dc'); y += 30 + 58; }
  y += 30; c.font = '600 32px Inter'; const sw = Math.min(inner, c.measureText(d.status).width + 64);
  rr(c, (W - sw) / 2, y, sw, 62, 31); c.fillStyle = '#dbe7e0'; c.fill(); para(c, [d.status], W / 2, y + 15, '600 32px Inter', '#1e6a4b', 32);
  brand(c, y + 62 + 56, 46, INK, { cx: W / 2 });
}

// Revista: título grande em cima e a capa inclinada
function revista(c, d, img) {
  bg(c);
  const x = SAFE.side + 20, w = W - 2 * x;
  let y = SAFE.top + 40;
  if (d.who) y = para(c, [d.who], x, y, '600 36px Inter', 'rgba(255,255,255,.82)', 36, 'left') + 26;
  y = para(c, fit(c, '700 92px Literata', d.title, w, 3), x, y, '700 92px Literata', '#fff', 100, 'left') + 14;
  y = para(c, fit(c, '500 40px Inter', d.author, w, 1), x, y, '500 40px Inter', GOLD2, 48, 'left');
  const by = SAFE.bottom - 50;                       // linha do status
  const top = y + 70, bottom = by - (d.rating ? 70 + 30 : 0) - 60;
  const ch = Math.max(360, Math.min(840, bottom - top)), cw = ch / 1.5;
  c.save(); c.translate(W / 2 + 40, top + ch / 2); c.rotate(.05); coverBox(c, img, -cw / 2, -ch / 2, cw, ch, 18, true, d); c.restore();
  if (d.rating) stars(c, d.rating, x, by - 80, 56, 'rgba(255,255,255,.18)', 'left');
  para(c, fit(c, '600 34px Inter', d.status, w - 300, 1), x, by - 4, '600 34px Inter', 'rgba(255,255,255,.88)', 34, 'left');
  brand(c, by - 18, 42, '#fff', { right: W - x });
}

// Card: o card da biblioteca do app, como os adesivos de música nos stories
function card(c, d, img) {
  bg(c);
  const cw = 620, pad = 32, iw = cw - pad * 2, ih = iw * 1.5;
  const tl = fit(c, '700 50px Literata', d.title, iw, 2), al = fit(c, '500 32px Inter', d.author, iw, 1);
  const ch = pad + ih + 28 + tl.length * 60 + 8 + 40 + (d.rating ? 22 + 44 : 0) + 30 + 44 + pad;
  const total = (d.who ? 36 + 34 : 0) + ch, cx = (W - cw) / 2;
  let y = centerY(total);
  if (d.who) y = para(c, [d.who], W / 2, y, '600 36px Inter', 'rgba(255,255,255,.85)', 36) + 34;
  const cy = y;
  c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 60; c.shadowOffsetY = 24; rr(c, cx, cy, cw, ch, 44); c.fillStyle = '#fff'; c.fill(); c.restore();
  coverBox(c, img, cx + pad, cy + pad, iw, ih, 28, false, d);
  y = cy + pad + ih + 28;
  y = para(c, tl, cx + pad, y, '700 50px Literata', INK, 60, 'left') + 8;
  y = para(c, al, cx + pad, y, '500 32px Inter', MUTE, 40, 'left');
  if (d.rating) { stars(c, d.rating, cx + pad, y + 22, 44, '#e4e8e5', 'left'); y += 22 + 44; }
  y += 30;
  ['p', 'e', 'a'].forEach((k, i) => fmIcon(c, k, cx + pad + i * 62, y + 2, 40, d.fmts.includes(k)));
  brand(c, y, 36, INK, { right: cx + cw - pad });
}

const DRAW = { classico, cartao, revista, card };
/** Desenha o story no contexto 2D (de um canvas 1080×1920). */
export function drawStory(c, style, d, img) { (DRAW[style] || classico)(c, d, img || null); }

/** Janela de compartilhar: escolha do estilo, prévia e botões. url = imagem pronta (ou '' enquanto desenha). */
export function sheetHTML({ style, url, alt, tr, canShare, esc, link }) {
  const chips = STYLES.map(s => `<button class="chip ${s === style ? 'on' : ''}" data-a="ststyle" data-v="${s}" role="radio" aria-checked="${s === style}">${tr(STYLE_NAMES[s])}</button>`).join('');
  return `<div class="sh" data-a="close"><div class="stsh"><h2>${tr('Compartilhar nos stories')}</h2>
  <div class="chips stpick" role="radiogroup" aria-label="${tr('Estilo')}">${chips}</div>
  <div class="stprev">${url ? `<img src="${url}" alt="${esc(alt)}">` : `<div class="stwait" role="status">${tr('Montando a imagem…')}</div>`}</div>
  <button class="btn" data-a="stshare" ${url ? '' : 'disabled'}>${tr(canShare ? 'Compartilhar' : 'Baixar imagem')}</button>
  <div class="two">${link ? `<button class="btn ghost" data-a="stlink">${tr('Enviar link do livro')}</button>` : ''}<button class="btn ghost" data-a="stback">${tr('Voltar')}</button></div></div></div>`;
}
