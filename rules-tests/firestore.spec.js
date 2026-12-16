// Regras do Firestore no emulador: npm run test:rules (precisa de Java para o emulador).
// Fica fora de tests/ porque o "npm test" roda sem emulador.
import { after, before, beforeEach, describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-xilo',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const db = (uid, verified = true) => env.authenticatedContext(uid, { email: `${uid}@ex.com`, email_verified: verified }).firestore();
const seed = fn => env.withSecurityRulesDisabled(c => fn(c.firestore()));
const friends = (a, b) => seed(async d => {
  await setDoc(doc(d, 'users', a, 'friends', b), { name: b });
  await setDoc(doc(d, 'users', b, 'friends', a), { name: a });
});
const book = { title: 'Dom Casmurro', author: 'Machado de Assis', pages: 256, cover: '', isbn: '', t: 'dom casmurro', by: 'ana', byName: 'Ana', at: 1, v: 1 };

describe('dados da pessoa', () => {
  test('cada um lê e grava só os próprios; e-mail não confirmado não entra', async () => {
    await assertSucceeds(setDoc(doc(db('ana'), 'users/ana/books/b1'), { title: 'x' }));
    await assertSucceeds(getDoc(doc(db('ana'), 'users/ana/notes/b1')));
    await assertFails(setDoc(doc(db('bia'), 'users/ana/books/b1'), { title: 'x' }));
    await assertFails(getDoc(doc(db('bia'), 'users/ana/books/b1')));
    await assertFails(setDoc(doc(db('ana', false), 'users/ana/books/b1'), { title: 'x' }));
  });

  test('amigos leem livros, listas e redes; notas e sessões continuam só do dono', async () => {
    await friends('ana', 'bia');
    await seed(async d => {
      for (const p of ['books/b1', 'lists/l1', 'shared/links', 'notes/b1', 'sessions/s1']) await setDoc(doc(d, 'users/ana/' + p), { x: 1 });
    });
    for (const p of ['books/b1', 'lists/l1', 'shared/links']) await assertSucceeds(getDoc(doc(db('bia'), 'users/ana/' + p)));
    for (const p of ['notes/b1', 'sessions/s1']) await assertFails(getDoc(doc(db('bia'), 'users/ana/' + p)));
    await assertFails(getDoc(doc(db('cris'), 'users/ana/books/b1')));
  });
});

describe('perfil público', () => {
  test('todo mundo logado lê; só a dona grava; busca limitada a 10', async () => {
    await seed(d => setDoc(doc(d, 'profiles/ana'), { name: 'Ana', photo: '' }));
    await assertSucceeds(getDoc(doc(db('bia'), 'profiles/ana')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'profiles/ana')));
    await assertFails(setDoc(doc(db('bia'), 'profiles/ana'), { name: 'Hack' }));
    await assertSucceeds(getDocs(query(collection(db('bia'), 'profiles'), where('nameLower', '==', 'ana'), limit(10))));
    await assertFails(getDocs(query(collection(db('bia'), 'profiles'), limit(50))));
  });

  test('foto: só link https ou vazio; bio até 200', async () => {
    const p = extra => setDoc(doc(db('ana'), 'profiles/ana'), { name: 'Ana', ...extra }, { merge: true });
    await assertSucceeds(p({ photo: '' }));
    await assertSucceeds(p({ photo: 'https://firebasestorage.googleapis.com/v0/b/x/o/avatars%2Fana%2Ffoto.jpg?alt=media&token=t&v=1' }));
    await assertFails(p({ photo: 'http://exemplo.com/a.jpg' }));
    await assertFails(p({ photo: 'javascript:alert(1)' }));
    await assertFails(p({ photo: 'https://x.com/"onerror=alert(1)' }));
    await assertFails(p({ photo: 42 }));
    await assertFails(p({ bio: 'x'.repeat(201) }));
  });
});

describe('amizade', () => {
  test('pedido só em nome próprio, com o id certo; quem bloqueou não recebe pedido', async () => {
    await assertSucceeds(setDoc(doc(db('ana'), 'requests/ana_bia'), { from: 'ana', to: 'bia' }));
    await assertFails(setDoc(doc(db('ana'), 'requests/cris_bia'), { from: 'cris', to: 'bia' }));
    await assertFails(setDoc(doc(db('ana'), 'requests/ana_ana'), { from: 'ana', to: 'ana' }));
    await seed(d => setDoc(doc(d, 'users/duda/blocked/ana'), { at: 1 }));
    await assertFails(setDoc(doc(db('ana'), 'requests/ana_duda'), { from: 'ana', to: 'duda' }));
  });

  test('aceitar grava a amizade no lado de quem pediu, só se houver o pedido', async () => {
    await assertFails(setDoc(doc(db('bia'), 'users/ana/friends/bia'), { name: 'Bia' }));
    await seed(d => setDoc(doc(d, 'requests/ana_bia'), { from: 'ana', to: 'bia' }));
    await assertSucceeds(setDoc(doc(db('bia'), 'users/ana/friends/bia'), { name: 'Bia' }));
    await assertFails(setDoc(doc(db('cris'), 'users/ana/friends/bia'), { name: 'Bia' }));
    await assertSucceeds(deleteDoc(doc(db('bia'), 'users/ana/friends/bia')));
  });

  test('pedidos: só as duas pessoas leem e apagam', async () => {
    await seed(d => setDoc(doc(d, 'requests/ana_bia'), { from: 'ana', to: 'bia' }));
    await assertSucceeds(getDoc(doc(db('bia'), 'requests/ana_bia')));
    await assertFails(getDoc(doc(db('cris'), 'requests/ana_bia')));
    await assertFails(deleteDoc(doc(db('cris'), 'requests/ana_bia')));
    await assertSucceeds(deleteDoc(doc(db('ana'), 'requests/ana_bia')));
  });
});

describe('catálogo', () => {
  test('qualquer pessoa cadastra como dona; capa só http(s) ou imagem embutida', async () => {
    await assertSucceeds(setDoc(doc(db('ana'), 'catalog/c1'), book));
    await assertFails(setDoc(doc(db('ana'), 'catalog/c2'), { ...book, by: 'bia' }));
    await assertFails(setDoc(doc(db('ana'), 'catalog/c3'), { ...book, cover: 'javascript:alert(1)' }));
    await assertFails(setDoc(doc(db('ana'), 'catalog/c4'), { ...book, admin: true }));
    await assertFails(setDoc(doc(db('ana'), 'catalog/c5'), { ...book, v: 2 }));
    await assertSucceeds(setDoc(doc(db('ana'), 'catalog/c6'), { ...book, cover: 'data:image/jpeg;base64,AAAA', bigSrc: 'https://m.media-amazon.com/images/P/8535914846.01.LZZZZZZZ.jpg', bigFp: 'AAAA' }));
    await assertFails(setDoc(doc(db('ana'), 'catalog/c7'), { ...book, bigSrc: 'javascript:alert(1)', bigFp: 'x' }));
  });

  test('só a dona altera, com a versão subindo de 1 em 1; admin também', async () => {
    await seed(d => setDoc(doc(d, 'catalog/c1'), book));
    await assertSucceeds(updateDoc(doc(db('ana'), 'catalog/c1'), { pages: 300, v: 2 }));
    await assertFails(updateDoc(doc(db('ana'), 'catalog/c1'), { pages: 310, v: 2 }));
    await assertFails(updateDoc(doc(db('bia'), 'catalog/c1'), { pages: 1, v: 3 }));
    await seed(d => setDoc(doc(d, 'admins/root'), {}));
    await assertSucceeds(updateDoc(doc(db('root'), 'catalog/c1'), { pages: 320, v: 3 }));
    await assertFails(deleteDoc(doc(db('ana'), 'catalog/c1')));
    await assertSucceeds(deleteDoc(doc(db('root'), 'catalog/c1')));
  });

  test('exclusão de conta: a dona se retira do registro, sem mudar mais nada', async () => {
    await seed(d => setDoc(doc(d, 'catalog/c1'), book));
    await assertFails(updateDoc(doc(db('ana'), 'catalog/c1'), { by: '', byName: '', title: 'Outro' }));
    await assertSucceeds(updateDoc(doc(db('ana'), 'catalog/c1'), { by: '', byName: '' }));
  });
});

describe('empréstimos e denúncias', () => {
  test('empréstimo só para amigo, registrado pelo dono; o amigo lê', async () => {
    await assertFails(setDoc(doc(db('ana'), 'loans/ana_b1'), { owner: 'ana', borrower: 'bia' }));
    await friends('ana', 'bia');
    await assertSucceeds(setDoc(doc(db('ana'), 'loans/ana_b1'), { owner: 'ana', borrower: 'bia' }));
    await assertFails(setDoc(doc(db('ana'), 'loans/bia_b1'), { owner: 'ana', borrower: 'bia' }));
    await assertSucceeds(getDoc(doc(db('bia'), 'loans/ana_b1')));
    await assertFails(getDoc(doc(db('cris'), 'loans/ana_b1')));
    await assertFails(updateDoc(doc(db('bia'), 'loans/ana_b1'), { borrower: 'cris' }));
  });

  test('denúncia: formato fixo, em nome próprio; só quem denunciou e admins leem', async () => {
    const r = { by: 'ana', kind: 'user', target: 'bia', name: 'Bia', reason: 'spam', text: '', at: 1 };
    await assertSucceeds(setDoc(doc(db('ana'), 'reports/ana_user_bia'), r));
    await assertFails(setDoc(doc(db('ana'), 'reports/ana_user_cris'), r));
    await assertFails(setDoc(doc(db('ana'), 'reports/ana_user_ana'), { ...r, target: 'ana' }));
    await assertFails(getDoc(doc(db('bia'), 'reports/ana_user_bia')));
    await seed(d => setDoc(doc(d, 'admins/root'), {}));
    await assertSucceeds(getDoc(doc(db('root'), 'reports/ana_user_bia')));
  });

  test('painel admin: admin lista e resolve denúncias; os outros não listam', async () => {
    await seed(async d => {
      await setDoc(doc(d, 'admins/root'), {});
      await setDoc(doc(d, 'reports/ana_user_bia'), { by: 'ana', kind: 'user', target: 'bia', name: 'Bia', reason: 'spam', text: '', at: 1 });
    });
    await assertSucceeds(getDocs(query(collection(db('root'), 'reports'), limit(100))));
    await assertFails(getDocs(query(collection(db('bia'), 'reports'), limit(100))));
    await assertSucceeds(deleteDoc(doc(db('root'), 'reports/ana_user_bia')));
  });

  test('importação do Goodreads: cada um registra a própria; só admin lista; a pessoa lê e apaga as dela', async () => {
    const r = { by: 'ana', byName: 'Ana', n: 120, lists: 3, at: 1 };
    await assertSucceeds(setDoc(doc(db('ana'), 'importLog/i1'), r));
    await assertFails(setDoc(doc(db('ana'), 'importLog/i2'), { ...r, by: 'bia' }));
    await assertFails(setDoc(doc(db('ana'), 'importLog/i3'), { ...r, n: 0 }));
    await assertFails(setDoc(doc(db('ana'), 'importLog/i4'), { ...r, extra: 1 }));
    await assertFails(setDoc(doc(db('ana'), 'importLog/i5'), { ...r, byName: 'x'.repeat(81) }));
    await assertFails(setDoc(doc(db('ana', false), 'importLog/i6'), r));
    await assertFails(updateDoc(doc(db('ana'), 'importLog/i1'), { n: 5 }));
    await assertFails(getDocs(query(collection(db('bia'), 'importLog'), limit(50))));
    await assertFails(getDoc(doc(db('bia'), 'importLog/i1')));
    await assertSucceeds(getDocs(query(collection(db('ana'), 'importLog'), where('by', '==', 'ana'))));
    await seed(d => setDoc(doc(d, 'admins/root'), {}));
    await assertSucceeds(getDocs(query(collection(db('root'), 'importLog'), limit(50))));
    await assertSucceeds(deleteDoc(doc(db('ana'), 'importLog/i1')));
  });

  test('admin apaga e edita registro do catálogo; os outros não apagam', async () => {
    await seed(async d => { await setDoc(doc(d, 'admins/root'), {}); await setDoc(doc(d, 'catalog/c1'), book); });
    await assertFails(deleteDoc(doc(db('ana'), 'catalog/c1')));
    await assertSucceeds(setDoc(doc(db('root'), 'catalog/c1'), { isbn: '9788535914849', v: 2 }, { merge: true }));
    await assertSucceeds(deleteDoc(doc(db('root'), 'catalog/c1')));
  });
});
