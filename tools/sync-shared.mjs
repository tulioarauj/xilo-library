// Copia para functions/shared/ os módulos de public/js/books que as Cloud Functions também usam.
// O deploy das Functions só leva a pasta functions/, então elas não podem importar de public/ direto.
// Rode depois de mudar um desses arquivos (npm run sync:shared); um teste falha se a cópia estiver velha,
// e o deploy das Functions roda esta cópia antes (predeploy em firebase.json).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const SHARED = ['isbn.js', 'text.js', 'duplicates.js', 'catalogSync.js'];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const HEADER = '// Gerado por tools/sync-shared.mjs a partir de public/js/books/ — não edite aqui, edite lá e rode npm run sync:shared.\n';
export const srcPath = f => join(root, 'public/js/books', f);
export const outPath = f => join(root, 'functions/shared', f);
export const expected = f => HEADER + readFileSync(srcPath(f), 'utf8');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(join(root, 'functions/shared'), { recursive: true });
  for (const f of SHARED) writeFileSync(outPath(f), expected(f));
  console.log('functions/shared:', SHARED.join(', '));
}
