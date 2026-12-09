// Gêneros do Xilo: lista fixa (montada a partir dos assuntos dos livros mais lidos em português no Open Library)
// e a tradução dos assuntos das fontes (bagunçados, em várias línguas) para essa lista.

// k = chave guardada no catálogo; f = gênero de ficção (true), não ficção (false) ou ambos (null).
// A ordem daqui desempata a sugestão automática (o mais específico primeiro); na tela vale sortedGenres().
export const GENRES = [
  { k: 'romance', pt: 'Romance', en: 'Romance', es: 'Romance', f: true },
  { k: 'realismo-magico', pt: 'Realismo mágico', en: 'Magical realism', es: 'Realismo mágico', f: true },
  { k: 'fantasia', pt: 'Fantasia', en: 'Fantasy', es: 'Fantasía', f: true },
  { k: 'ficcao-cientifica', pt: 'Ficção científica', en: 'Science fiction', es: 'Ciencia ficción', f: true },
  { k: 'suspense', pt: 'Suspense e mistério', en: 'Mystery & thriller', es: 'Suspense y misterio', f: true },
  { k: 'terror', pt: 'Terror', en: 'Horror', es: 'Terror', f: true },
  { k: 'aventura', pt: 'Aventura', en: 'Adventure', es: 'Aventura', f: true },
  { k: 'ficcao-historica', pt: 'Ficção histórica', en: 'Historical fiction', es: 'Ficción histórica', f: true },
  { k: 'distopia', pt: 'Distopia', en: 'Dystopia', es: 'Distopía', f: true },
  { k: 'classicos', pt: 'Clássicos', en: 'Classics', es: 'Clásicos', f: true },
  { k: 'ficcao', pt: 'Ficção', en: 'Fiction', es: 'Ficción', f: true },
  { k: 'contos', pt: 'Contos', en: 'Short stories', es: 'Cuentos', f: true },
  { k: 'poesia', pt: 'Poesia', en: 'Poetry', es: 'Poesía', f: null },
  { k: 'teatro', pt: 'Teatro', en: 'Drama', es: 'Teatro', f: null },
  { k: 'humor', pt: 'Humor', en: 'Humor', es: 'Humor', f: null },
  { k: 'jovem-adulto', pt: 'Jovem adulto', en: 'Young adult', es: 'Juvenil', f: null },
  { k: 'infantil', pt: 'Infantil', en: 'Children', es: 'Infantil', f: null },
  { k: 'quadrinhos', pt: 'Quadrinhos e mangá', en: 'Comics & manga', es: 'Cómics y manga', f: null },
  { k: 'literatura-brasileira', pt: 'Literatura brasileira', en: 'Brazilian literature', es: 'Literatura brasileña', f: null },
  { k: 'biografia', pt: 'Biografia e memórias', en: 'Biography & memoir', es: 'Biografía y memorias', f: false },
  { k: 'historia', pt: 'História', en: 'History', es: 'Historia', f: false },
  { k: 'autoajuda', pt: 'Autoajuda', en: 'Self-help', es: 'Autoayuda', f: false },
  { k: 'negocios', pt: 'Negócios e finanças', en: 'Business & finance', es: 'Negocios y finanzas', f: false },
  { k: 'psicologia', pt: 'Psicologia', en: 'Psychology', es: 'Psicología', f: false },
  { k: 'filosofia', pt: 'Filosofia', en: 'Philosophy', es: 'Filosofía', f: false },
  { k: 'religiao', pt: 'Religião e espiritualidade', en: 'Religion & spirituality', es: 'Religión y espiritualidad', f: false },
  { k: 'ciencia', pt: 'Ciência', en: 'Science', es: 'Ciencia', f: false },
  { k: 'sociedade', pt: 'Política e sociedade', en: 'Politics & society', es: 'Política y sociedad', f: false },
  { k: 'saude', pt: 'Saúde e bem-estar', en: 'Health & wellness', es: 'Salud y bienestar', f: false },
  { k: 'arte', pt: 'Arte e cultura', en: 'Arts & culture', es: 'Arte y cultura', f: false },
];
export const GENRE_KEYS = GENRES.map(g => g.k);
export const MAX_GENRES = 3;
export const genreName = (k, lang = 'pt') => { const g = GENRES.find(x => x.k === k); return g ? g[lang] || g.pt : ''; };
// Gêneros em ordem alfabética do idioma da tela
export const sortedGenres = (lang = 'pt') => [...GENRES].sort((a, b) => (a[lang] || a.pt).localeCompare(b[lang] || b.pt, lang, { sensitivity: 'base' }));
export const cleanGenres = l => [...new Set((Array.isArray(l) ? l : []).filter(k => GENRE_KEYS.includes(k)))].slice(0, MAX_GENRES);

// Padrões sobre o assunto normalizado (sem acento, minúsculo). Inglês, português, espanhol e francês, como vêm nas fontes.
const R = {
  romance: /\b(romance|love stories|love|man-woman relationships|erotica|romans d'amour|novela romantica|contemporary romance|chick lit)\b/,
  'realismo-magico': /\b(magic(al)? realism|realismo magico|realisme magique)\b/,
  fantasia: /\b(fantasy|fantasia|fantastique|magic(?! realism)|magia|wizards|witches|dragons|mythology|imaginary places|imaginary wars|fairy|faeries|elves)\b/,
  'ficcao-cientifica': /\b(science fiction|ficcao cientifica|ciencia ficcion|science-fiction|life on other planets|interplanetary voyages|space warfare|time travel|robots|extraterrestrial|cyberpunk)\b/,
  suspense: /\b(thrillers?|suspense|myster(y|ies)|detective|crime|murder|investigation|policial|misterio|serial killers?|espionage|spy stories)\b/,
  terror: /\b(horror|terror|ghosts?|supernatural|paranormal|vampires|zombies|demonology|haunted)\b/,
  aventura: /\b(adventure|aventura|aventuras|quests? \(expeditions\)|action & adventure|survival)\b/,
  'ficcao-historica': /\b(historical fiction|historical|ficcion historica|romance historico)\b/,
  distopia: /\b(dystopia|dystopian|dystopias|distopia)\b/,
  classicos: /\b(classic literature|classics|classicos|classiques)\b/,
  contos: /\b(short stories|contos|cuentos)\b/,
  poesia: /\b(poetry|poems|poesia|poesie|poemas)\b/,
  teatro: /\b(plays|theater|theatre|teatro|tragedies)\b/,
  humor: /\b(humor|humour|humorous|comic fiction)\b/,
  'jovem-adulto': /\b(young adult|juvenile fiction|ficcion juvenil|novela juvenil|literatura juvenil)\b/,
  infantil: /\b(children's (fiction|stories|literature|books)|picture books|juvenile literature|infantil|pour la jeunesse|readers \(primary\)|fairy tales)\b/,
  quadrinhos: /\b(comics|comic books|graphic novels?|manga|quadrinhos|historietas)\b/,
  'literatura-brasileira': /\b(brazilian (literature|fiction|poetry)|literatura brasileira|ficcao brasileira|romance brasileiro)\b/,
  biografia: /\b(biography|biographies|autobiography|memoirs?|biografia|autobiografia|memorias)\b/,
  historia: /\b(history|historia|histoire|world war|civilization|antiquities)\b/,
  autoajuda: /\b(self-help|self help|self-actualization|self-realization|self-improvement|personal growth|conduct of life|success|habit|motivation|autoajuda|autoayuda|happiness|mindfulness)\b/,
  negocios: /\b(business|economics|finance|financial|investments?|management|leadership|entrepreneurship|marketing|money|negocios|economia|financas)\b/,
  psicologia: /\b(psychology|psicologia|psychologie|psychotherapy|emotions|mental health|neuroscience)\b/,
  filosofia: /\b(philosophy|filosofia|philosophie|ethics|stoics|existentialism)\b/,
  religiao: /\b(religion|religious|spiritual|spirituality|spiritualism|christian|christianity|bible|biblia|theology|god|buddhism|religiao|meditation)\b/,
  ciencia: /\b(science|physics|biology|astronomy|cosmology|evolution|mathematics|chemistry|ciencia|genetics|universe)\b/,
  sociedade: /\b(political science|politics|politica|sociology|social conditions|racism|feminism|democracy|social history|economic conditions)\b/,
  saude: /\b(health|diet|nutrition|medicine|fitness|wellness|sleep|saude)\b/,
  arte: /\b(art|arts|music|cinema|film|photography|architecture|design|culture|cultura)\b/,
};
const FICTION = /\b(fiction|novels?|romans?|novela|ficcion|ficcao|nouvelles|literary)\b/;
const NONFICTION = /\b(nonfiction|non-fiction)\b/;
const GRAPHIC = /graphic novels?/;
// Assuntos que só atrapalham (marcadores de lista, nível de leitura, prêmios, coleções)
const NOISE = /^(nyt:|series:|collectionid:|award:|place:|person:|time:|reading level|new york times|large type|open library|long now|open_syllabus|accessible book|protected daisy|in library|translations into|spanish language materials|english language)/;

// Assuntos de uma obra -> até 3 gêneros, do mais citado ao menos citado
export function genresFromSubjects(subjects) {
  // Só sem acento e em minúsculas (a pontuação importa: "children's", "action & adventure")
  const all = (subjects || []).map(s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()).filter(Boolean);
  const raw = all.filter(s => !NOISE.test(s));
  if (!raw.length) return [];
  // Ficção ou não ficção: conta os assuntos (as listas do NYT, ruído para gênero, dizem bem isso)
  const fic = all.filter(s => FICTION.test(s.replace(GRAPHIC, '')) && !NONFICTION.test(s)).length, non = all.filter(s => NONFICTION.test(s)).length;
  const isFiction = fic > non;
  const score = {};
  for (const s of raw) for (const g of GENRES) if (R[g.k] && R[g.k].test(s)) score[g.k] = (score[g.k] || 0) + 1;
  // "history", "psychology", "science"… em romance são tema, não gênero; e vice-versa
  for (const g of GENRES) if (score[g.k] && ((isFiction && g.f === false) || (!isFiction && g.f === true && fic === 0))) delete score[g.k];
  if (!isFiction) delete score['ficcao-historica'];
  // Fica só o que tem peso perto do gênero principal: um assunto solto (ex.: uma adaptação em quadrinhos) não vira gênero
  // Poucos assuntos de quadrinhos num livro de texto costumam ser adaptações em HQ, não o livro
  if (score.quadrinhos < 2 || score.quadrinhos * 3 < fic) delete score.quadrinhos;
  const top = Math.max(0, ...Object.values(score)), min = Math.max(1, Math.ceil(top * 0.4));
  const out = Object.entries(score).filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || GENRE_KEYS.indexOf(a[0]) - GENRE_KEYS.indexOf(b[0])).map(([k]) => k);
  const specific = out.filter(k => k !== 'ficcao');
  if (isFiction && !specific.some(k => GENRES.find(g => g.k === k).f === true)) specific.push('ficcao');
  return specific.slice(0, MAX_GENRES);
}
