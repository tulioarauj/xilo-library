// Versão do app (versionamento semântico). Mostrada em Perfil › Conta.
// Ao lançar: atualize aqui e no package.json (um teste confere), escreva a versão em novidades.html,
// mude o V do sw.js e use a mesma versão no app Android. A tag release_X.Y.Z é criada pelo workflow de deploy.
export const VERSION = '1.12.0';

/** Lê a versão de um version.js baixado do site (para o aviso de versão nova). */
export const parseVersion = text => (/VERSION\s*=\s*'(\d+\.\d+\.\d+)'/.exec(String(text || '')) || [])[1] || null;

/** a é mais nova que b? (só avisa de versão mais nova; uma cópia velha em cache não gera aviso) */
export function isNewer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
