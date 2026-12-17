// Top 100 mangás no Brasil (Rascasse, ranking de 2026 por audiência estimada) -> Open Library -> ISBN brasileiro -> BrasilAPI (CBL).
//
//   node tools/manga-top100.mjs [--todas]
//
// Para cada título: busca a obra no Open Library em português, pega as edições com ISBN brasileiro (978-85 ou 978-65)
// e confirma cada ISBN na BrasilAPI. Sem --todas, confere só a primeira edição brasileira de cada título.
// Grava tools/out/manga-top100.csv e mostra o total no fim.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const UA = 'XiloLib-manga-top100/1.0';
const TODAS = process.argv.includes('--todas');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Fonte: https://rascasse.com/explore/br/top/subtype/manga (páginas 1 a 4). Ficaram de fora 5 itens que não são obras:
// Junji Ito, Tite Kubo e Hiro Mashima (autores), Weekly Shōnen Jump (revista) e "Jutsu (Naruto)" (trocado por Naruto).
const TITULOS = [
  'Blast of Tempest', 'Berserk', 'Hunter x Hunter', 'My Hero Academia', 'Yu-Gi-Oh!', 'Fairy Tail', 'Saint Seiya', 'Inuyasha',
  'Vinland Saga', 'Death Note', 'Reborn!', 'Akame ga Kill!', 'Akira', 'Vagabond', 'Soul Eater', 'Doraemon', 'Made in Abyss',
  'Gintama', 'Colorful', 'Magico', 'Sword Art Online', 'Hellsing', 'Neon Genesis Evangelion', 'Kimi ni Todoke',
  'Highschool of the Dead', 'Elfen Lied', 'Zatch Bell', 'Fruits Basket', 'Gantz', 'Uzumaki', 'Claymore', 'Beck', 'Black Butler',
  'Beelzebub', 'Nana', 'Ranma 1/2', 'Captain Tsubasa', 'Monster', 'Shaman King', 'Blue Exorcist', 'Rurouni Kenshin', 'Slam Dunk',
  'Naruto', 'Freezing', 'Fullmetal Alchemist', 'D.Gray-man', 'Afro Samurai', 'Battle Vixens', 'Saint Seiya: The Lost Canvas',
  'Urusei Yatsura', 'Lucky Star', 'Chobits', 'Toriko', 'Pandora Hearts', 'Vampire Knight', 'Black Lagoon', 'Rosario + Vampire',
  'Medabots', 'Parasyte', 'Fist of the North Star', 'Yotsuba&!', 'Deadman Wonderland', 'Crayon Shin-chan', 'Blade of the Immortal',
  'Blue Spring Ride', 'Saint Seiya Episode.G', 'Tokyo Mew Mew', 'Attack on Titan', 'Princess Jellyfish', 'Eyeshield 21', 'Love Lab',
  'Tsubasa: Reservoir Chronicle', 'Lone Wolf and Cub', 'Chihayafuru', 'Drifters', 'Strawberry 100%', "Heaven's Lost Property",
  'Sekai-ichi Hatsukoi', 'Nodame Cantabile', 'Rave Master', 'Blood Lad', 'Rozen Maiden', 'Chibi Maruko-chan', 'Yowamushi Pedal',
  'Saint Seiya: Next Dimension', 'Battle Angel Alita', "Natsume's Book of Friends", 'Inu x Boku SS', 'The Prince of Tennis',
  'Negima', 'Skip Beat!', 'The Rose of Versailles', 'Mobile Suit Gundam: The Origin', 'Mobile Suit Crossbone Gundam',
  'Monster Hunter Orage', 'Karneval'
];

let last = 0;
async function getJson(url, tries = 3) {
  for (let t = 1; t <= tries; t++) {
    const wait = last + 1100 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.json();
      await sleep(r.status === 429 ? 30000 : 3000 * t);
    } catch { await sleep(3000 * t); }
  }
  return null;
}

const brIsbn = s => /^978(85|65)\d{8}$/.test(s);
const csv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

const rows = [];
let titulosComEdicao = 0, isbnsNaCbl = 0;
for (const [i, titulo] of TITULOS.entries()) {
  const q = `title:"${titulo.replace(/"/g, '')}" language:por`;
  const j = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=20&fields=key,title,editions,editions.isbn,editions.title,editions.language`);
  const isbns = [...new Set(((j && j.docs) || []).flatMap(d => ((d.editions && d.editions.docs) || []).flatMap(e => e.isbn || [])).filter(brIsbn))];
  if (isbns.length) titulosComEdicao++;
  let naCbl = 0;
  for (const isbn of TODAS ? isbns : isbns.slice(0, 1)) {
    const b = await getJson('https://brasilapi.com.br/api/isbn/v1/' + isbn);
    if (b && b.title) naCbl++;
    rows.push([i + 1, titulo, isbn, b && b.title ? 'sim' : 'não', b && b.title, b && b.publisher, b && b.year, b && b.provider]);
  }
  if (!isbns.length) rows.push([i + 1, titulo, '', '', '', '', '', '']);
  isbnsNaCbl += naCbl;
  console.log(`${String(i + 1).padStart(3)}. ${titulo}: ${isbns.length} ISBN(s) brasileiro(s) no Open Library, ${naCbl} na BrasilAPI`);
}

mkdirSync(OUT, { recursive: true });
const head = ['posicao', 'titulo', 'isbn', 'na_brasilapi', 'titulo_brasilapi', 'editora', 'ano', 'fonte_brasilapi'];
writeFileSync(join(OUT, 'manga-top100.csv'), [head, ...rows].map(r => r.map(csv).join(',')).join('\n') + '\n');
console.log(`\n${TITULOS.length} títulos. ${titulosComEdicao} têm edição brasileira no Open Library. ${isbnsNaCbl} ISBN(s) confirmados na BrasilAPI.`);
console.log('Detalhes em tools/out/manga-top100.csv');
