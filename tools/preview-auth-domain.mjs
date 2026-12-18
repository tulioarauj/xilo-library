// Usado pelo workflow "Preview do PR": põe (ou tira, quando o PR fecha) o domínio do canal de preview
// na lista de domínios autorizados do Firebase Auth, para o login do Google funcionar no preview.
// Entrada (env): TOKEN (access token do Google), ACTION (evento do PR), URL (do deploy; vazio no "closed"), CHANNEL, PROJECT.
const { TOKEN, ACTION, CHANNEL } = process.env;
let url = process.env.URL;
const PROJECT = process.env.PROJECT || 'xilo-library-staging';
const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

async function api(method, u, body) {
  const r = await fetch(u, { method, headers, body: body && JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${u} → ${r.status}: ${t}`);
  return t ? JSON.parse(t) : {};
}

if (!url) {
  // PR fechado: descobre o endereço do canal antes de ele ser apagado
  try {
    url = (await api('GET', `https://firebasehosting.googleapis.com/v1beta1/sites/${PROJECT}/channels/${CHANNEL}`)).url;
  } catch (e) {
    console.log('Canal não encontrado; nada a remover.', e.message);
    process.exit(0);
  }
}
const host = new URL(url).hostname;
// Só mexe em domínios de preview deste site, nunca nos de produção
if (!host.startsWith(`${PROJECT}--`) || !/\.web\.app$/.test(host)) throw new Error(`Domínio inesperado: ${host}`);

const cfgUrl = `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/config`;
const cfg = await api('GET', cfgUrl);
const atual = cfg.authorizedDomains || [];
const remover = ACTION === 'closed';
const nova = remover ? atual.filter(d => d !== host) : [...new Set([...atual, host])];
if (nova.length === atual.length) {
  console.log(remover ? `${host} já não estava autorizado.` : `${host} já estava autorizado.`);
  process.exit(0);
}
await api('PATCH', `${cfgUrl}?updateMask=authorizedDomains`, { authorizedDomains: nova });
console.log(remover ? `Removido dos domínios autorizados: ${host}` : `Autorizado no login: ${host}`);
