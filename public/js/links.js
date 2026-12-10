// Redes no perfil. Para Instagram, TikTok, X e YouTube guarda só o usuário e monta o link aqui;
// Skoob, Goodreads e "outro link" não têm endereço por usuário, então guardam o link inteiro (só https, do site certo).
// Tudo o que vem do Firestore passa de novo por linkHref antes de virar <a href>: um amigo não consegue injetar um link qualquer.
export const BIO_MAX = 120;

// Ícone da rede em SVG: contorno (padrão) ou preenchido, para logos que só funcionam cheios
export const netIcon = (n, size = 20) => n.fill
  ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${n.d}"${n.t?` transform="${n.t}"`:''} fill="currentColor" fill-rule="evenodd"/></svg>`
  : `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${n.d}"/></svg>`;
const HANDLE = /^[A-Za-z0-9._-]{1,40}$/;
const SAFE_URL = /^https:\/\/[^\s"'<>`\\]{1,200}$/;

export const NETS = [
  { k: 'ig', name: 'Instagram', site: /^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i, url: h => 'https://www.instagram.com/' + h,
    d: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M17.5 6.5h.01' },
  { k: 'tt', name: 'TikTok', site: /^(?:https?:\/\/)?(?:www\.)?tiktok\.com\//i, url: h => 'https://www.tiktok.com/@' + h,
    // Centrado e no mesmo tamanho dos outros ícones (o desenho original ficava pequeno e acima do centro)
    d: 'M13.7 3v12.9a5 5 0 1 1-5-5 M13.7 3c.56 3.36 2.8 5.6 6.7 5.6' },
  { k: 'x', name: 'X', site: /^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\//i, url: h => 'https://x.com/' + h,
    d: 'M4 4h4.5L20 20h-4.5z M20 4l-6.6 7.2 M4 20l6.6-7.2' },
  { k: 'yt', name: 'YouTube', site: /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\//i, url: h => 'https://www.youtube.com/@' + h,
    d: 'M3 7.5C3 6 4 5 5.5 5h13C20 5 21 6 21 7.5v9c0 1.5-1 2.5-2.5 2.5h-13C4 19 3 18 3 16.5z M10 9l5 3-5 3z' },
  { k: 'sk', name: 'Skoob', link: /^https:\/\/(?:www\.)?skoob\.com\.br\//i,
    // Coruja do logo do Skoob, preenchida (fill: true): olhos, bico e livro aberto vazados (evenodd)
    fill: true,
    // Um pouco menor: preenchido e mais alto que os outros, parecia mais pesado
    t: 'translate(12 12) scale(.95) translate(-12 -12.25)',
    d: 'M4 2.5L12 6.3L20 2.5V11c0 5.2-3.5 9.2-8 11c-4.5-1.8-8-5.8-8-11z M11.8 10.6a3.4 3.4 0 1 1-6.8 0a3.4 3.4 0 1 1 6.8 0z M19 10.6a3.4 3.4 0 1 1-6.8 0a3.4 3.4 0 1 1 6.8 0z M10.4 11.4a1.3 1.3 0 1 1-2.6 0a1.3 1.3 0 1 1 2.6 0z M16.2 11.4a1.3 1.3 0 1 1-2.6 0a1.3 1.3 0 1 1 2.6 0z M11.1 14.2h1.8L12 15.9z M5.6 15.4l6.4 3.3 6.4-3.3v1.7l-6.4 3.3-6.4-3.3z' },
  { k: 'gr', name: 'Goodreads', link: /^https:\/\/(?:www\.)?goodreads\.com\//i,
    // "g" minúsculo do logo do Goodreads: bojo redondo e haste que desce e faz o gancho
    d: 'M18.5 8.9a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0z M18.5 2.4v13.8a5.7 5.7 0 0 1-5.7 5.7c-2.5 0-4.6-1.2-5.5-3.2' },
  { k: 'web', name: '', link: /^https:\/\//i,
    d: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7' },
];
const byKey = Object.fromEntries(NETS.map(n => [n.k, n]));

// O que a pessoa digitou → o valor guardado. '' = campo vazio; null = inválido.
export function normLink(k, raw) {
  const n = byKey[k], v = String(raw ?? '').trim();
  if (!n) return null;
  if (!v) return '';
  if (n.url) {
    // Aceita "@usuario", "usuario" ou o link do perfil no próprio site
    let h = v.replace(n.site, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^@/, '');
    if (h.includes('/')) return null;
    return HANDLE.test(h) ? h : null;
  }
  // Outro esquema (javascript:, mailto:…) é recusado; sem esquema, vira https
  if (!/^https?:\/\//i.test(v) && /^[a-z][a-z0-9+.-]*:/i.test(v)) return null;
  const u = /^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : 'https://' + v;
  return validUrl(u) && n.link.test(u) ? u : null;
}

// https, sem caracteres que quebrem o HTML, e com um domínio de verdade (tem ponto, sem porta estranha)
function validUrl(u) {
  if (!SAFE_URL.test(u)) return false;
  try { const p = new URL(u); return p.protocol === 'https:' && p.hostname.includes('.') && !p.username && !p.password; } catch { return false; }
}

// Valor guardado → link para abrir, ou '' se não for um valor válido
export function linkHref(k, v) {
  const n = byKey[k];
  if (!n || typeof v !== 'string' || !v) return '';
  if (n.url) return HANDLE.test(v) ? n.url(v) : '';
  return validUrl(v) && n.link.test(v) ? v : '';
}

// Doc de redes já limpo (só chaves conhecidas e valores válidos), na ordem de NETS
export function cleanLinks(o) {
  const r = {};
  for (const n of NETS) { const h = linkHref(n.k, o && o[n.k]); if (h) r[n.k] = o[n.k]; }
  return r;
}

export const normBio = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, BIO_MAX);
