import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editionKey, checkDuplicates, similarity, validIsbn13 } from '../public/js/books/duplicates.js';
import { tKey } from '../public/js/books/text.js';

const DC_PENGUIN = { cid: 'i9788582850350', title: 'Dom Casmurro', author: 'Machado de Assis', isbn: '9788582850350', pub: 'Penguin-Companhia', year: 2016 };
const DC_ATICA = { cid: 'i9788508000005', title: 'Dom Casmurro', author: 'Machado de Assis', isbn: '9788508000005', pub: 'Ática', year: 1997 };
const DC_SEM_ISBN = { cid: tKey('Dom Casmurro', 'Machado de Assis'), title: 'Dom Casmurro', author: 'Machado de Assis', isbn: '' };

test('editionKey: ISBN tem prioridade; sem ISBN e sem extras é a chave antiga', () => {
  assert.equal(editionKey({ title: 'Dom Casmurro', author: 'Machado de Assis', isbn13: '9788582850350' }), 'i9788582850350');
  assert.equal(editionKey({ title: 'Dom Casmurro', author: 'Machado de Assis' }), tKey('Dom Casmurro', 'Machado de Assis'));
});

test('editionKey: edições sem ISBN de editoras ou anos diferentes têm chaves diferentes', () => {
  const a = editionKey({ title: 'Dom Casmurro', author: 'Machado de Assis', pub: 'Garnier', year: 1899 });
  const b = editionKey({ title: 'Dom Casmurro', author: 'Machado de Assis', pub: 'Garnier', year: 1900 });
  const c = editionKey({ title: 'Dom Casmurro', author: 'Machado de Assis', pub: 'Garnier', year: 1899, ed: '2ª ed.' });
  assert.notEqual(a, b); assert.notEqual(a, c);
  assert.equal(a, 'tdom-casmurro_machado-de-assis~garnier~1899~');
  assert.ok(!/[/]/.test(c));
});

test('validIsbn13 só aceita ISBN com dígito verificador certo', () => {
  assert.equal(validIsbn13('8582850352'), '9788582850350');
  assert.equal(validIsbn13('8582850353'), '');
  assert.equal(validIsbn13(''), '');
});

test('ISBN-10 e ISBN-13 equivalentes: é a mesma edição', () => {
  const r = checkDuplicates({ title: 'Dom Casmurro', author: 'Machado de Assis', isbn: '85-8285-035-2' }, [DC_PENGUIN, DC_ATICA]);
  assert.equal(r.exact, DC_PENGUIN);
});

test('mesma obra, outro ISBN: não é duplicata, vira sugestão marcada como outra edição', () => {
  const r = checkDuplicates({ title: 'Dom Casmurro', author: 'Machado de Assis', isbn: '9788535910667' }, [DC_PENGUIN, DC_ATICA]);
  assert.equal(r.exact, null);
  assert.deepEqual(r.similar.map(x => [x.cid, x.otherEdition]), [['i9788582850350', true], ['i9788508000005', true]]);
});

test('livro sem ISBN: igual em título, autor, editora, ano e edição é a mesma edição', () => {
  const rec = { cid: 'x', title: 'Dom Casmurro', author: 'Machado de Assis', pub: 'Garnier', year: 1899, isbn: '' };
  assert.equal(checkDuplicates({ title: 'dom casmurro', author: 'MACHADO DE ASSIS', pub: 'garnier', year: '1899' }, [rec]).exact, rec);
  // Mesma chave antiga (registro sem ISBN e sem extras)
  assert.equal(checkDuplicates({ title: 'Dom Casmurro', author: 'Machado de Assis' }, [DC_SEM_ISBN]).exact, DC_SEM_ISBN);
});

test('livro sem ISBN de outra editora: não é duplicata, só sugestão', () => {
  const r = checkDuplicates({ title: 'Dom Casmurro', author: 'Machado de Assis', pub: 'Garnier', year: 1899 }, [DC_SEM_ISBN, DC_PENGUIN]);
  assert.equal(r.exact, null);
  assert.deepEqual(r.similar.map(x => x.cid), [DC_SEM_ISBN.cid, DC_PENGUIN.cid]);
  assert.ok(r.similar.every(x => !x.otherEdition));
});

test('títulos parecidos geram sugestão; autores diferentes não', () => {
  const r1 = checkDuplicates({ title: 'Dom Casmuro', author: 'Machado de Assis' }, [DC_PENGUIN]);
  assert.equal(r1.similar.length, 1);
  const r2 = checkDuplicates({ title: 'Dom Casmurro', author: 'Fulano de Tal' }, [DC_PENGUIN]);
  assert.equal(r2.similar.length, 0);
  const r3 = checkDuplicates({ title: 'Quincas Borba', author: 'Machado de Assis' }, [DC_PENGUIN]);
  assert.equal(r3.similar.length, 0);
});

test('similarity', () => {
  assert.equal(similarity('Dom Casmurro', 'dom casmurro'), 1);
  assert.ok(similarity('Dom Casmurro', 'Dom Casmuro') > 0.85);
  assert.ok(similarity('Dom Casmurro', 'Quincas Borba') < 0.3);
  assert.equal(similarity('', 'x'), 0);
});

test('findOwned: acha meu exemplar por catálogo, ISBN ou título e autor', async () => {
  const { findOwned } = await import('../public/js/books/duplicates.js');
  const mine = [
    { id: 1, title: 'A Hora da Estrela', author: 'Clarice Lispector', cid: 'c1' },
    { id: 2, title: 'Outro', author: 'X', isbn: '9788535910667' },
  ];
  assert.equal(findOwned(mine, { title: 'Qualquer', author: 'Y', cid: 'c1' }).id, 1);
  assert.equal(findOwned(mine, { title: 'Diferente', author: 'Z', isbn: '8535910662' }).id, 2);
  assert.equal(findOwned(mine, { title: 'a hora da estrela', author: 'CLARICE LISPECTOR' }).id, 1);
  assert.equal(findOwned(mine, { title: 'Flores para Algernon', author: 'Daniel Keyes' }), null);
});

test('coverByText: só aceita a mesma obra e o mesmo autor', async () => {
  const { coverByText } = await import('../public/js/books/duplicates.js');
  const ed = (title, authors, cover, subtitle = '') => ({ title, subtitle, authors, cover });
  const book = { title: 'Torto Arado', author: 'Itamar Vieira Junior' };
  assert.equal(coverByText([ed('Torto arado', ['Itamar Vieira Júnior'], 'https://x/1.jpg')], book), 'https://x/1.jpg');
  // Primeiro resultado sem capa é pulado
  assert.equal(coverByText([ed('Torto Arado', ['Itamar Vieira Junior'], ''), ed('Torto Arado', ['Itamar Vieira'], 'https://x/2.jpg')], book), 'https://x/2.jpg');
  // Outro título ou outro autor: nada
  assert.equal(coverByText([ed('Torto Arado: edição comentada de estudo', ['Fulano'], 'https://x/3.jpg')], book), '');
  assert.equal(coverByText([ed('Salvar o Fogo', ['Itamar Vieira Junior'], 'https://x/4.jpg')], book), '');
  assert.equal(coverByText([ed('Torto Arado', ['Outra Pessoa'], 'https://x/5.jpg')], book), '');
  // Subtítulo: no título do livro ou separado na fonte
  assert.equal(coverByText([ed('Sapiens', ['Yuval Noah Harari'], 'https://x/6.jpg')], { title: 'Sapiens: Uma breve história da humanidade', author: 'Yuval Noah Harari' }), 'https://x/6.jpg');
  assert.equal(coverByText([ed('Sapiens', ['Yuval Noah Harari'], 'https://x/7.jpg', 'Uma breve história da humanidade')], { title: 'Sapiens: Uma breve história da humanidade', author: 'Harari, Yuval' }), 'https://x/7.jpg');
  assert.equal(coverByText([], book), '');
  assert.equal(coverByText([ed('Torto Arado', ['Itamar'], 'https://x/8.jpg')], { title: 'Torto Arado', author: '' }), '');
});
