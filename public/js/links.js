// Redes no perfil. Para Instagram, TikTok, X e YouTube guarda só o usuário e monta o link aqui;
// Skoob, Goodreads e "outro link" não têm endereço por usuário, então guardam o link inteiro (só https, do site certo).
// Tudo o que vem do Firestore passa de novo por linkHref antes de virar <a href>: um amigo não consegue injetar um link qualquer.
export const BIO_MAX = 120;
const HANDLE = /^[A-Za-z0-9._-]{1,40}$/;
const SAFE_URL = /^https:\/\/[^\s"'<>`\\]{1,200}$/;

export const NETS = [
  { k: 'ig', name: 'Instagram', site: /^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i, url: h => 'https://www.instagram.com/' + h,
    d: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M17.5 6.5h.01' },
  { k: 'tt', name: 'TikTok', site: /^(?:https?:\/\/)?(?:www\.)?tiktok\.com\//i, url: h => 'https://www.tiktok.com/@' + h,
    d: 'M14 3v11.5a4.5 4.5 0 1 1-4.5-4.5 M14 3c.5 3 2.5 5 6 5' },
  { k: 'x', name: 'X', site: /^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\//i, url: h => 'https://x.com/' + h,
    d: 'M4 4h4.5L20 20h-4.5z M20 4l-6.6 7.2 M4 20l6.6-7.2' },
  { k: 'yt', name: 'YouTube', site: /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\//i, url: h => 'https://www.youtube.com/@' + h,
    d: 'M3 7.5C3 6 4 5 5.5 5h13C20 5 21 6 21 7.5v9c0 1.5-1 2.5-2.5 2.5h-13C4 19 3 18 3 16.5z M10 9l5 3-5 3z' },
  { k: 'sk', name: 'Skoob', link: /^https:\/\/(?:www\.)?skoob\.com\.br\//i,
    d: 'M2 5h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z M22 5h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z' },
  { k: 'gr', name: 'Goodreads', link: /^https:\/\/(?:www\.)?goodreads\.com\//i,
    // "g" minúsculo do logo do Goodreads: bojo redondo e haste que desce e faz o gancho
    d: 'M18.5 9.5a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0z M18.5 3v13.8a5.7 5.7 0 0 1-5.7 5.7c-2.5 0-4.6-1.2-5.5-3.2' },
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
