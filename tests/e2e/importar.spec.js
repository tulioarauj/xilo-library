// Importar do Goodreads: passo a passo, arquivo errado, prévia, importar (livros, estantes viram listas, notas privadas),
// registro da importação (importLog) e importar de novo sem duplicar.
import { test, expect } from '@playwright/test';
import { db, newUser, signIn, tab, sheet, uniq, bookOf, waitQuery } from './helpers.js';

const HEAD = 'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies';
const row = o => {
  const d = { id: '1', title: '', author: '', isbn: '=""', isbn13: '=""', rating: '0', pub: '', binding: '', pages: '', year: '', oyear: '', read: '', added: '', shelves: '', excl: 'to-read', review: '', notes: '', count: '0', owned: '0', ...o };
  const q = v => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  return [d.id, d.title, d.author, '', '', d.isbn, d.isbn13, d.rating, '4.1', d.pub, d.binding, d.pages, d.year, d.oyear, d.read, d.added, d.shelves, '', d.excl, d.review, '', d.notes, d.count, d.owned].map(q).join(',');
};

function csv(tag) {
  const t = n => `${tag} ${n}`;
  return {
    titles: [t('Lido'), t('Lendo'), t('Quero')],
    shelf: `clube-${tag.split(' ').pop()}`,
    file: '﻿' + [HEAD,
      row({ id: '1', title: t('Lido'), author: 'Ana Prosa', rating: '5', pages: '210', read: '2025/03/10', added: '2025/01/02', shelves: `clube-${tag.split(' ').pop()}`, excl: 'read', review: 'Gostei muito', count: '1' }),
      row({ id: '2', title: t('Lendo'), author: 'Beto Verso', binding: 'Kindle Edition', pages: '340', added: '2025/02/01', shelves: 'currently-reading', excl: 'currently-reading' }),
      row({ id: '3', title: t('Quero'), author: 'Cida Conto', binding: 'Audible Audio', pages: '150', added: '2025/06/01', excl: 'to-read' }),
    ].join('\r\n') + '\r\n',
  };
}

async function openImport(page) {
  await tab(page, 'Perfil');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await sheet(page).getByRole('button', { name: /Importar dados/ }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Importar dados' })).toBeVisible();
  await expect(sheet(page).getByRole('heading', { name: '1. Exporte do Goodreads' })).toBeVisible();
}
const upload = (page, name, text) => sheet(page).locator('[data-a=impfile]').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

test('arquivo que não é do Goodreads mostra o erro', async ({ page }) => {
  await signIn(page, await newUser(uniq('Dirce Importa')));
  await openImport(page);
  await upload(page, 'planilha.csv', 'nome,idade\nAna,30\n');
  await expect(sheet(page).locator('#imperr')).toContainText('não parece a exportação do Goodreads');
  await upload(page, 'vazio.csv', '');
  await expect(sheet(page).locator('#imperr')).toContainText('vazio');
});

test('importar livros, estantes e notas; importar de novo não duplica', async ({ page }) => {
  const u = await newUser(uniq('Elma Importa'));
  await signIn(page, u);
  const { titles, shelf, file } = csv(uniq('Goodreads'));
  await openImport(page);
  await upload(page, 'goodreads_library_export.csv', file);
  await expect(sheet(page).getByText('3 livros para importar')).toBeVisible();
  await expect(sheet(page).getByText('Lidos: 1')).toBeVisible();
  await expect(sheet(page).getByText('Lendo: 1')).toBeVisible();
  await expect(sheet(page).getByText('Quero ler: 1')).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: /Criar listas a partir das estantes/ })).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByRole('button', { name: 'Importar 3 livros' }).click();
  await expect(sheet(page).getByText('✓ 3 livros importados.')).toBeVisible();
  await expect(sheet(page).getByText('1 estante virou lista.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Ver minha biblioteca' }).click();
  for (const t of titles) await expect(page.locator('#lg')).toContainText(t);

  await expect.poll(async () => (await db.collection(`users/${u.uid}/books`).get()).size).toBe(3);
  const lido = await bookOf(u.uid, titles[0]), lendo = await bookOf(u.uid, titles[1]), quero = await bookOf(u.uid, titles[2]);
  expect(lido).toMatchObject({ status: 'read', rating: 5, pages: 210 });
  expect(lido.reads[0].f).toBe('2025-03-10');
  expect(lendo).toMatchObject({ status: 'reading', fmts: ['e'] });
  expect(quero).toMatchObject({ status: 'want', fmts: [] }); // quero ler sem ter o livro: sem formato
  await expect.poll(async () => (await db.doc(`users/${u.uid}/notes/${lido.id}`).get()).data()?.t).toContain('Gostei muito');
  const L = (await db.collection(`users/${u.uid}/lists`).get()).docs.map(d => d.data());
  // A estante vira lista com nome legível (clube-xyz → Clube xyz)
  expect(L).toEqual([expect.objectContaining({ name: 'Clube ' + shelf.slice(6), books: [lido.id] })]);
  await waitQuery(db.collection('importLog').where('by', '==', u.uid), 1);
  // Em segundo plano os livros entram no catálogo
  await expect.poll(async () => (await bookOf(u.uid, titles[2]))?.cid, { timeout: 30_000 }).toBeTruthy();

  await openImport(page);
  await upload(page, 'goodreads_library_export.csv', file);
  await expect(sheet(page).getByText('Todos os livros deste arquivo já estão na sua biblioteca.')).toBeVisible();
});

test('sem criar listas das estantes', async ({ page }) => {
  const u = await newUser(uniq('Fábia Importa'));
  await signIn(page, u);
  const { file } = csv(uniq('Sem listas'));
  await openImport(page);
  await upload(page, 'goodreads_library_export.csv', file);
  await sheet(page).getByRole('button', { name: /Criar listas a partir das estantes/ }).click();
  await sheet(page).getByRole('button', { name: 'Importar 3 livros' }).click();
  await expect(sheet(page).getByText('✓ 3 livros importados.')).toBeVisible();
  await expect.poll(async () => (await db.collection(`users/${u.uid}/books`).get()).size).toBe(3);
  expect((await db.collection(`users/${u.uid}/lists`).get()).size).toBe(0);
});
