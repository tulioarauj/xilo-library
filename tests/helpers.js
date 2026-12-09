// fetch simulado: rotas [regex, resposta]. A resposta pode ser { status, body, headers }, uma função (url, opts) => resposta,
// ou um Error (simula rede fora). Guarda as URLs pedidas em calls.
export function mockFetch(routes) {
  const calls = [];
  const f = async (url, opts = {}) => {
    calls.push(url);
    const hit = routes.find(([re]) => re.test(url));
    let r = hit ? hit[1] : { status: 404, body: null };
    if (typeof r === 'function') r = await r(url, opts);
    if (r instanceof Error) throw r;
    const h = r.headers || {};
    return { ok: r.status >= 200 && r.status < 300, status: r.status, headers: { get: k => h[k] ?? null }, json: async () => r.body };
  };
  f.calls = calls;
  return f;
}

// Armazenamento em memória com a mesma interface do localStorage
export function memStorage() {
  const m = new Map();
  return {
    get length() { return m.size; }, key: i => [...m.keys()][i] ?? null,
    getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)
  };
}

// Relógio controlado pelo teste; sleep avança o relógio na hora
export function fakeClock(t = 1_000_000) {
  const c = { t, now: () => c.t, slept: [], sleep: async ms => { c.slept.push(ms); c.t += ms; } };
  return c;
}

// Respostas de exemplo no formato real das APIs (resumidas)
export const FX = {
  olEdition: {
    key: '/books/OL26331930M', title: 'Dom Casmurro', subtitle: 'romance', number_of_pages: 256, covers: [-1, 8231856],
    publishers: ['Penguin-Companhia'], publish_date: '2016', languages: [{ key: '/languages/por' }],
    isbn_13: ['9788582850350'], isbn_10: ['8582850352']
  },
  olSearchIsbn: { docs: [{ key: '/works/OL1W', title: 'Dom Casmurro', author_name: ['Machado de Assis'], number_of_pages_median: 240, cover_i: 111 }] },
  brasil: {
    isbn: '9788582850350', title: 'Dom Casmurro', subtitle: null, authors: ['Machado de Assis'], publisher: 'Penguin-Companhia',
    synopsis: 'Bentinho e Capitu.', year: 2016, page_count: 264, cover_url: 'https://exemplo.com/capa.jpg', provider: 'cbl'
  },
  olSearchText: lang => ({
    docs: [
      { key: '/works/OL1W', title: 'Dom Casmurro', author_name: ['Machado de Assis'], number_of_pages_median: 240, cover_i: 111,
        editions: { docs: [{ key: '/books/OL9M', title: lang ? 'Dom Casmurro (ed. ' + lang + ')' : 'Dom Casmurro', number_of_pages_median: 250, cover_i: 222, publisher: ['Ática'], publish_date: ['1997'], language: ['por'], isbn: ['8508000000', '9788508000000'] }] } },
      { key: '/works/OL2W', title: 'Quincas Borba', author_name: ['Machado de Assis'], cover_i: 0 }
    ]
  })
};
