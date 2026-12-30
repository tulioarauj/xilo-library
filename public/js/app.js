// Xilo Lib: telas, estado e sincronização com o Firebase. Carregado por index.html.
import{initializeApp}from"https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import{getAuth,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,onAuthStateChanged,signOut,connectAuthEmulator,reauthenticateWithPopup,deleteUser,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,updateProfile,reauthenticateWithCredential,EmailAuthProvider}from"https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import{getFirestore,onSnapshot,initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,getDoc,getDocs,setDoc,deleteDoc,query,where,limit,writeBatch,documentId,orderBy,startAfter,collectionGroup,terminate,clearIndexedDbPersistence,connectFirestoreEmulator}from"https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import{isbn13to10,validIsbn13}from"./books/isbn.js";
import{CAT_FIELDS,safeU,applyCopyPatch}from"./books/catalogSync.js";
import{nz,slug}from"./books/text.js";
import{createHttp}from"./books/http.js";
import{createBookSearch,DEFAULT_PROVIDERS}from"./books/search.js";
import{createGoogleBooksProvider}from"./books/providers/googlebooks.js";
import{createWikidataProvider}from"./books/providers/wikidata.js";
import{kwOf,queryTokens,kwQueryToken,matchesTokens,createCatalogFirstSearch,DETAIL_FIELDS,catRecord,cleanDetails,cleanDesc,missingInCatalog,realChanges,histEntry}from"./books/catalog.js";
import{importSnapshot,sourceLabel}from"./books/normalizer.js";
import*as ST from"./story.js";
import{enableSheetDrag}from"./sheetdrag.js";
import{editionKey,checkDuplicates,findOwned,coverByText}from"./books/duplicates.js";
import{sortedGenres,MAX_GENRES,cleanGenres,genreName}from"./books/genres.js";
import{anonPatch,chunks,exportData,confirmOk,CONFIRM_WORD,checkAuthForm,authMsg}from"./account.js";
import{NETS,BIO_MAX,netIcon,normLink,linkHref,cleanLinks,normBio}from"./links.js";
import{REASONS,REPORT_TEXT_MAX,reportDoc,reportId,notBlocked,reqKey,upsertReq,upsertFriend}from"./safety.js";
import{VERSION,parseVersion,isNewer}from"./version.js";
import{cleanPhoto,isGooglePhoto,googlePhotoLarge,avatarPath,withVersion}from"./photo.js";
import{openCropper}from"./cropper.js";
import{FAV,cleanName,newListId,fromDoc,sortLists,hasBook,toggleBook,dropBook,booksOf,listDocs}from"./books/lists.js";
import{DICT}from"./i18n.js";
import{parseGoodreads,planImport,countStatus,toBook,importIds}from"./books/goodreads.js";
import{adminSheet,importLog,recChanges}from"./admin.js";
// 1) COLE AQUI a configuração do seu app web (Firebase Console > Configurações do projeto)
const firebaseConfig={apiKey:"AIzaSyBiPwPTti1QlYHYQEJxEn3gxePI0saLOto",authDomain:"xilo-library.firebaseapp.com",projectId:"xilo-library",storageBucket:"xilo-library.firebasestorage.app",messagingSenderId:"532855880072",appId:"1:532855880072:web:3cce14ae5970884dcce23d"};
// Staging (xilo-library-staging.web.app e os previews dos PRs): outro projeto Firebase, com banco, Storage, login e Functions separados da produção
const stagingConfig={apiKey:"AIzaSyBhGNSCIHmGzcWZEhf9IE-7QrHhUPyk5Wo",authDomain:"xilo-library-staging.firebaseapp.com",projectId:"xilo-library-staging",storageBucket:"xilo-library-staging.firebasestorage.app",messagingSenderId:"831863938909",appId:"1:831863938909:web:270bba9f721b2d768b12b4"};
const STAGING=/^xilo-library-staging(--[a-z0-9-]+)?\.(web\.app|firebaseapp\.com)$/.test(location.hostname);
if(STAGING)document.documentElement.classList.add('is-staging');
// 2) Chave da Google Books API (opcional). Sem ela a busca no Google funciona com cota baixa.
//    Google Cloud > APIs e serviços > ativar "Books API" > Credenciais > chave restrita ao site e à Books API.
const GBOOKS_KEY='AIzaSyBjE7RlZUohN2IrvmkdSMDdM0qAQ21vjPI';
// Testes de ponta a ponta (tests/e2e): só no próprio computador (localhost) e com xiloEmu=1 no aparelho, o app usa os emuladores do Firebase
const EMU=['localhost','127.0.0.1'].includes(location.hostname)&&localStorage.getItem('xiloEmu')==='1';
const app=initializeApp(EMU?{...firebaseConfig,projectId:'demo-xilo',storageBucket:'demo-xilo.appspot.com'}:STAGING?stagingConfig:firebaseConfig),auth=getAuth(app),db=(()=>{try{return initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch(e){console.warn(e);return getFirestore(app)}})();
if(EMU){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)}
const K='leitura.v1',$=s=>document.querySelector(s),NOW=new Date(),CY=NOW.getFullYear();
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dk=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const monday=d=>{const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
const LG=(l=>['pt','en','es'].includes(l)?l:'en')(((navigator.languages||[navigator.language])[0]||'pt').slice(0,2).toLowerCase());
const tr=(k,p)=>{let s=(DICT[LG]||{})[k]||k;if(p)for(const x in p)s=s.replace('{'+x+'}',p[x]);return s};
const WD=Array.from({length:7},(_,i)=>new Date(2024,0,1+i).toLocaleDateString(LG,{weekday:'narrow'}));
document.documentElement.lang=LG;auth.useDeviceLanguage();
const NAVL={pt:{week:'Início',lib:'Biblioteca',lists:'Listas',stats:'Progresso',friends:'Perfil'},en:{week:'Home',lib:'Library',lists:'Lists',stats:'Progress',friends:'Profile'},es:{week:'Inicio',lib:'Biblioteca',lists:'Listas',stats:'Progreso',friends:'Perfil'}}[LG];
document.querySelectorAll('nav button').forEach(b=>{b.lastChild.textContent=NAVL[b.dataset.v]});const NAVP=document.querySelector('nav [data-v=friends] b').innerHTML;
const IC=d=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const FM={p:[IC('<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>'),tr('Físico')],
  e:[IC('<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M9 7h6M9 11h6M9 15h3"/>'),tr('Ebook')],
  a:[IC('<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>'),tr('Audiolivro')]};
const tm=n=>n===0?tr('Ainda não lido'):n===1?tr('Lido 1 vez'):tr('Lido {n} vezes',{n});
let secOpen={},secBook=null,libSt=localStorage.getItem('xiloSt')||'',libSort=localStorage.getItem('xiloSort')||'recent',lf={fm:[],au:[],lent:false},lauQ='',logDay=0,pgDraft=null;
let S={books:[],sessions:[],goal:350,yg:{},notes:{},friends:[],lists:[]},me=null,social={inc:[],out:[],loans:[],res:undefined},fview=null,lendOther=null,qrImg='',user=null,ready=false,tab='week',libQ='',syear=CY,sheet=null,draft=null,arm=null,isAdmin=false,cedits=[],editsNoted=false,lview=null,lform=null,lpq='',deleting=false,delBusy=false,delStep='',dconf='';
// blocked = pessoas que bloqueei (users/{eu}/blocked); rep = denúncia sendo escrita (sheet 'rep')
let blocked=[],rep=null;
let synced={b:{},s:{},u:'',n:{},l:{}},chain=Promise.resolve();
const msg=(t,ok)=>{const m=$('#msg');m.textContent=t;m.style.background=ok?'var(--g)':'#c0392b';m.hidden=!t;if(t)setTimeout(()=>m.hidden=true,5000)};
const uref=(...p)=>p.length?doc(db,'users',user.uid,...p):doc(db,'users',user.uid);
async function loadAll(){
  const[gb,gs,gd,gn,gf,gl,gp]=await Promise.all([getDocs(collection(db,'users',user.uid,'books')),getDocs(collection(db,'users',user.uid,'sessions')),getDoc(uref()),getDocs(collection(db,'users',user.uid,'notes')),getDocs(collection(db,'users',user.uid,'friends')),getDocs(collection(db,'users',user.uid,'lists')),getDocs(collection(db,'users',user.uid,'plists'))]);
  S.notes=Object.fromEntries(gn.docs.map(d=>[d.id,d.data().t||'']));S.friends=gf.docs.map(d=>({...d.data(),uid:d.id}));
  S.books=gb.docs.map(d=>norm(d.data())).sort((a,b)=>b.id-a.id);S.sessions=gs.docs.map(d=>d.data());
  S.lists=sortLists([...gl.docs.map(d=>fromDoc(d.id,d.data(),false)),...gp.docs.map(d=>fromDoc(d.id,d.data(),true))]);
  const ud=gd.exists()?gd.data():{};S.goal=ud.goal||350;S.yg=ud.yg||{};
  synced={b:Object.fromEntries(S.books.map(b=>[b.id,JSON.stringify(b)])),s:Object.fromEntries(S.sessions.map(x=>[x.id,JSON.stringify(x)])),u:JSON.stringify([S.goal,S.yg]),n:{...S.notes},l:Object.fromEntries(Object.entries(listDocs(S.lists)).map(([k,v])=>[k,JSON.stringify(v)]))};
  // Notas saem do documento do livro (que amigos podem ler) e vão para users/{uid}/notes, só do dono
  let mig=false;for(const b of S.books)if('note' in b){if(b.note&&!S.notes[b.id])S.notes[b.id]=b.note;delete b.note;mig=true}if(mig)save();
  try{await ensureProfile()}catch(e){console.error(e)}
  try{isAdmin=(await getDoc(doc(db,'admins',user.uid))).exists()}catch(e){}
  syncCat().then(amzFill).then(thumbFill).then(bigFill);loadEdits()}
const saveFail=e=>{console.error(e);synced={b:{},s:{},u:'',n:{},l:{}};msg(tr('Não foi possível salvar. Verifique a conexão.'))};
function save(){chain=chain.then(async()=>{if(!user||deleting)return;try{
  const ops=[],ids=new Set(S.books.map(b=>String(b.id)));
  for(const b of S.books){const j=JSON.stringify(b);if(synced.b[b.id]!==j){ops.push(w=>w.set(uref('books',String(b.id)),b));synced.b[b.id]=j}}
  for(const id in synced.b)if(!ids.has(id)){ops.push(w=>w.delete(uref('books',id)));delete synced.b[id]}
  const sids=new Set(S.sessions.map(x=>x.id));
  for(const x of S.sessions){const j=JSON.stringify(x);if(x.id&&synced.s[x.id]!==j){ops.push(w=>w.set(uref('sessions',x.id),x));synced.s[x.id]=j}}
  for(const id in synced.s)if(!sids.has(id)){ops.push(w=>w.delete(uref('sessions',id)));delete synced.s[id]}
  for(const id of new Set([...Object.keys(S.notes),...Object.keys(synced.n)])){const v=S.notes[id]||'';if(v!==(synced.n[id]||'')){ops.push(v?w=>w.set(uref('notes',id),{t:v}):w=>w.delete(uref('notes',id)));if(v)synced.n[id]=v;else delete synced.n[id]}}
  const ld=listDocs(S.lists);for(const k in ld){const j=JSON.stringify(ld[k]),v=ld[k];if(synced.l[k]!==j){ops.push(w=>w.set(uref(...k.split('/')),v));synced.l[k]=j}}
  for(const k in synced.l)if(!(k in ld)){ops.push(w=>w.delete(uref(...k.split('/'))));delete synced.l[k]}
  const uj=JSON.stringify([S.goal,S.yg]);if(uj!==synced.u){const v={goal:S.goal,yg:S.yg};ops.push(w=>w.set(uref(),v,{merge:true}));synced.u=uj}
  // Sem await: offline o Firestore guarda as escritas no aparelho e envia ao reconectar
  for(let i=0;i<ops.length;i+=400){const w=writeBatch(db);ops.slice(i,i+400).forEach(f=>f(w));w.commit().catch(saveFail)}
}catch(e){console.error(e);synced={b:{},s:{},u:'',n:{},l:{}};msg(tr('Não foi possível salvar. Verifique a conexão.'))}})}
async function login(){const p=new GoogleAuthProvider();try{await signInWithPopup(auth,p)}catch(e){
  if(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'){try{sessionStorage.setItem('xiloRedir','1')}catch(x){}return signInWithRedirect(auth,p)}
  if(!['auth/popup-closed-by-user','auth/cancelled-popup-request'].includes(e.code))msg(tr('Não foi possível entrar. Tente de novo.'))}}
const RIB='<path d="M176 0H336V440C336 352 176 352 176 440Z" fill="#e9a93a"/><path d="M176 440C176 352 336 352 336 440V408C336 322 176 322 176 408Z" fill="#f7d27a"/>';
const LOGO=s=>`<svg class="logo" width="${s}" height="${s}" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#1e6a4b"/>${RIB}</svg>`;
// Login: Google ou e-mail e senha. Conta por e-mail só entra depois de confirmar o e-mail.
let lg={mode:'',email:'',name:'',err:''};
const authed=()=>!!(user&&user.emailVerified);
const isGoogleUser=()=>!!(auth.currentUser&&auth.currentUser.providerData.some(p=>p.providerId==='google.com'));
// Ícones dos botões de login. O G do Google fica nas cores oficiais, sobre fundo branco (regras de marca do Google).
const GLOGO='<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const MAIL_I='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
// Aceite dos Termos de uso (regras de convivência): exigido pela Play Store para apps com conteúdo de usuários
const termsHTML=up=>`<p class="ba" style="text-align:center;margin:26px 0 0">${tr(up?'Ao criar a conta, você concorda com os {t} e a {p}.':'Ao entrar, você concorda com os {t} e a {p}.',{t:`<a class="lnk" style="margin:0;display:inline" href="termos.html" target="_blank" rel="noopener">${tr('Termos de uso')}</a>`,p:`<a class="lnk" style="margin:0;display:inline" href="privacidade.html" target="_blank" rel="noopener">${tr('Política de privacidade')}</a>`})}</p>`;
function loginView(){const top=`<div style="margin-top:12vh">${LOGO(84)}</div><h1 style="margin-top:20px">Xilo Lib</h1>`,priv=`<p class="tc"><a class="lnk" href="privacidade.html" target="_blank" rel="noopener">${tr('Privacidade')}</a></p>`;
  if(user&&!user.emailVerified)return`${top}<h2>${tr('Confirme seu e-mail')}</h2><p style="color:var(--mute);margin:0 0 18px">${tr('Enviamos um link de confirmação para {e}. Abra o e-mail, toque no link e volte aqui. Confira também a caixa de spam.',{e:`<b>${esc(user.email||'')}</b>`})}</p>
    <button class="btn" data-a="lgchk">${tr('Já confirmei')}</button><button class="btn soft" data-a="lgsend">${tr('Reenviar e-mail')}</button><p class="tc"><button class="lnk" data-a="logout">${tr('Usar outra conta')}</button></p>`;
  const intro=`<p style="color:var(--mute);margin:0 0 22px">${tr('Entre para guardar seus livros e leituras na sua conta e acessar de qualquer aparelho.')}</p>`;
  if(!lg.mode)return`${top}${intro}<button class="btn ico" data-a="login"><span class="gi">${GLOGO}</span>${tr('Entrar com Google')}</button><button class="btn ico alt" data-a="lgmode" data-v="in">${MAIL_I}${tr('Entrar com e-mail')}</button><p class="ba" style="text-align:center;margin:18px 0 0;font-size:14px">${tr('Não tem conta?')} <button class="lnk" style="margin:0;display:inline;font-size:inherit;font-weight:700;color:var(--ink)" data-a="lgmode" data-v="up">${tr('Criar conta')}</button></p>${termsHTML()}<p class="ba" style="text-align:center;margin:18px 0 0;opacity:.8"><a class="lnk" style="margin:0;display:inline" href="novidades.html" target="_blank" rel="noopener">Xilo Lib ${VERSION} · ${tr('Novidades')}</a></p>${firebaseConfig.apiKey.startsWith('COLE')?'<p class="empty">Falta colar a configuração do Firebase no index.html (veja o README).</p>':''}`;
  const m=lg.mode;
  return`${top}<form data-f="lg" novalidate>${m==='reset'?`<h2>${tr('Esqueci a senha')}</h2><p class="ba" style="margin:-6px 0 6px">${tr('Digite seu e-mail e enviaremos um link para criar uma senha nova.')}</p>`:`<div class="seg"><button type="button" data-a="lgmode" data-v="in" class="${m==='in'?'on':''}">${tr('Entrar')}</button><button type="button" data-a="lgmode" data-v="up" class="${m==='up'?'on':''}">${tr('Criar conta')}</button></div>`}
    ${m==='up'?`<label for="in-lgn">${tr('Nome')}</label><input id="in-lgn" data-a="lgn" value="${esc(lg.name)}" autocomplete="name" maxlength="60">`:''}
    <label for="in-lge">${tr('E-mail')}</label><input id="in-lge" data-a="lge" type="email" value="${esc(lg.email)}" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false">
    ${m!=='reset'?`<label for="lgp">${tr('Senha')}</label><input id="lgp" type="password" autocomplete="${m==='up'?'new-password':'current-password'}"${m==='up'?' minlength="6"':''}>${m==='up'?`<p class="ba" style="margin:6px 0 0">${tr('Pelo menos 6 caracteres.')}</p>`:''}`:''}
    <p id="lgerr" role="alert" style="color:#c0392b;margin:10px 0 0;min-height:1em">${esc(lg.err)}</p>
    <button class="btn" id="lgbtn" type="submit">${tr(m==='up'?'Criar conta':m==='reset'?'Enviar link':'Entrar')}</button>${m==='reset'?'':termsHTML(m==='up')}</form>
    ${m==='in'?`<p style="text-align:center;margin:4px 0 0"><button class="lnk" style="margin:0" data-a="lgmode" data-v="reset">${tr('Esqueci a senha')}</button></p>`:''}
    <button class="btn ghost" data-a="lgmode" data-v="${m==='reset'?'in':''}">‹ ${tr('Voltar')}</button>${m==='reset'?priv:''}`}
const lgErr=t=>{lg.err=t;const x=$('#lgerr');if(x)x.textContent=t};
async function authGo(){const m=lg.mode,pw=($('#lgp')||{}).value||'',bad=checkAuthForm(m,{name:lg.name,email:lg.email,pw});if(bad){lgErr(tr(bad));return}
  const b=$('#lgbtn');if(b)b.disabled=true;lgErr('');auth.languageCode=LG==='pt'?'pt-BR':LG;const email=lg.email.trim();
  try{if(m==='reset'){await sendPasswordResetEmail(auth,email);lg.mode='in';render();msg(tr('Se houver uma conta com esse e-mail, enviamos um link para criar uma senha nova.'),1);return}
    if(m==='in'){await signInWithEmailAndPassword(auth,email,pw);return}
    const c=await createUserWithEmailAndPassword(auth,email,pw);await updateProfile(c.user,{displayName:lg.name.trim()});await sendEmailVerification(c.user);render()}
  catch(e){console.warn(e.code);lgErr(tr(authMsg(e.code)))}finally{const b2=$('#lgbtn');if(b2)b2.disabled=false}}
async function verifyCheck(){const u=auth.currentUser;if(!u)return;try{await u.reload();if(u.emailVerified){await u.getIdToken(true);await startSession(u)}else msg(tr('Ainda não confirmado. Abra o link do e-mail que enviamos.'))}catch(e){fail(e)}}
// Catálogo compartilhado (catalog/{cid}): um registro por livro, usado por todos.
// cid = "i" + ISBN-13 quando se sabe o ISBN; senão "t" + título e autor normalizados.
// Cada pessoa guarda uma cópia dos dados no próprio livro (abre sem internet e os amigos leem direto);
// b.cid liga a cópia ao catálogo e b.cv diz qual versão do catálogo ela tem.
// Quem cadastrou (by) ou um admin (admins/{uid}) muda o catálogo direto; os outros mandam uma sugestão (catEdits) para aprovação.
// Campos copiados do catálogo para o livro de cada pessoa (e corrigíveis). A descrição (desc) fica só no catálogo.
const CF=CAT_FIELDS,FLN={gen:'Gêneros',title:'Título',author:'Autor',pages:'Páginas',cover:'Capa',sub:'Subtítulo',pub:'Editora',pyear:'Ano',lang:'Idioma',ed:'Edição',desc:'Descrição'};
// Capas vêm de outras pessoas: só aceita http(s) ou imagem embutida, sem aspas ou sinais que quebrem o HTML

// Liga um livro ao catálogo: usa o registro que já existe ou cria um novo com os dados deste livro.
// Com ISBN válido procura só pelo ISBN (outra edição com o mesmo título e autor é outro registro);
// sem ISBN, pela chave de edição (título + autor e, se houver, editora, ano e edição).
// Do registro que já existe só completa campos vazios da cópia: nunca troca o que a pessoa preencheu.
// O que o registro não tem e a cópia tem vira complemento (dona/admin grava; os outros mandam sugestão).
// Registro novo: grava a fonte (src), o retrato da importação (imports) e a criação no histórico (history), juntos.
// x: { desc, src: {p,k,id}, imp: {sources, data} }
const meName=()=>me?me.name:'';
// Registro do catálogo de um ISBN: o de id "i"+ISBN ou um registro antigo (id por título e autor) que ganhou o ISBN depois
async function catByIsbn(isbn){if(!isbn)return null;const g=await getDoc(doc(db,'catalog','i'+isbn));if(g.exists())return g;
  const q=await getDocs(query(collection(db,'catalog'),where('isbn','==',isbn),limit(1)));return q.docs[0]||null}
async function linkCat(b,isbn,x={}){if(!user||b.cid||!slug(b.title))return;isbn=validIsbn13(isbn);
  try{const keys=[editionKey({title:b.title,author:b.author,isbn13:isbn,pub:b.pub,year:b.pyear,ed:b.ed})];let hit=null;
    const g=isbn?await catByIsbn(isbn):await getDoc(doc(db,'catalog',keys[0]));if(g&&g.exists())hit=[g.id,g.data()];
    if(hit){const[k,c]=hit;for(const f of CF)if(!b[f]&&c[f])b[f]=f==='cover'?safeU(c[f]):f==='isbn'?validIsbn13(c[f]):c[f];b.cid=k;b.cv=c.v;
      const add=missingInCatalog(c,{...b,desc:cleanDesc(x.desc)},[...CF,'desc']);if(Object.keys(add).length)proposeCat(b,add,true)}
    else{const k=keys[0],ref=doc(db,'catalog',k),w=writeBatch(db);
      w.set(ref,catRecord({...b,cover:safeU(b.cover)},{isbn,isbn10:isbn?isbn13to10(isbn):'',desc:x.desc,src:x.src,uid:user.uid,name:meName()}));
      if(x.imp)w.set(doc(collection(ref,'imports')),{by:user.uid,byName:meName(),at:Date.now(),sources:x.imp.sources,data:x.imp.data});
      w.set(doc(collection(ref,'history')),histEntry({kind:'create',v:1,by:user.uid,byName:meName()}));
      // Se a gravação falhar (sem permissão, por exemplo), a cópia volta a ficar sem ligação e tenta de novo ao abrir o app
      b.cid=k;b.cv=1;
      // Espera a gravação (até 10 s, sem internet ela fica na fila) para a capa que vier depois achar o registro
      await within(w.commit().catch(e=>{console.error('[catálogo] não foi possível criar',k,e);if(b.cid===k){delete b.cid;delete b.cv;save()}}),10000,null)}
    save()}catch(e){console.error(e)}}
// Capa pela Amazon a partir do ISBN: o endereço da imagem traz o ISBN-10 (só existe para ISBN 978).
// Quando não há capa, a Amazon devolve um gif de 1 pixel: só vale a imagem com largura de verdade. Fica como link.
const amzCover=isbn=>{const i10=isbn13to10(isbn||'');if(!i10)return Promise.resolve('');const u=`https://m.media-amazon.com/images/P/${i10}.01.LZZZZZZZ.jpg`;
  return within(new Promise(ok=>{const im=new Image();im.referrerPolicy='no-referrer';im.onload=()=>ok(im.naturalWidth>1?u:'');im.onerror=()=>ok('');im.src=u}),10000,'')};
// Capa pelo título e autor nas fontes externas (livro sem ISBN, ou com ISBN que nenhuma fonte conhece). Fica como link.
const textCover=b=>within(books.byText(b.title+' '+b.author).then(L=>coverByText(L,b)).catch(()=>''),15000,'');
// Ao abrir: livros sem capa tentam a capa da Amazon (com ISBN) e depois a busca por título e autor
// (30 por vez; cada livro tenta uma vez por aparelho). A capa vai para a cópia da pessoa e para o registro do catálogo
// quando ela é a dona do registro ou admin: o servidor leva a capa às outras cópias (functions/catalogSync.js).
// Livros que já tentaram capa neste aparelho (cada um tenta uma vez)
const covTried=()=>{const k='xiloCov_'+user.uid;try{localStorage.removeItem('xiloAmz_'+user.uid);return new Set(JSON.parse(localStorage.getItem(k)||'[]'))}catch(e){return new Set()}};
const covMark=id=>{if(!user)return;const t=covTried();t.add(id);localStorage.setItem('xiloCov_'+user.uid,JSON.stringify([...t].slice(-2000)))};
// Capa de link externo vira uma imagem pequena guardada no livro (200 px, como no cadastro): abre na hora, sem baixar
// a imagem grande de outro site (a da Amazon chega a vários MB). Sem CORS no site ou em caso de erro, fica o link.
const small=async u=>u&&/^https?:/.test(u)&&!GCOVER.test(u)?await within(cacheCover(u),15000,u):u;
// Guarda o link original da capa que virou imagem pequena (bigSrc), para os stories usarem a capa grande.
// bigFp: final da imagem pequena; se a capa mudar depois (correção no catálogo), o link antigo deixa de valer.
const setCover=(b,orig,c)=>{b.cover=c;if(c!==orig&&c.startsWith('data:')){b.bigSrc=orig;b.bigFp=c.slice(-32)}else{delete b.bigSrc;delete b.bigFp}};
// Mudança de capa para o catálogo, com o link original quando há
const bigCh=b=>b.bigSrc?{cover:b.cover,bigSrc:b.bigSrc,bigFp:b.bigFp}:{cover:b.cover};
// No formulário: a capa que virou imagem pequena guarda o link original (o mesmo bigSrc/bigFp dos livros)
const draftBig=(d,orig,c)=>{if(c!==orig&&String(c).startsWith('data:')){d.bigSrc=orig;d.bigFp=c.slice(-32)}};
// Link grande do formulário, só se ainda for da capa atual
const draftBigOf=d=>d.bigSrc&&d.bigFp&&String(d.cover||'').slice(-32)===d.bigFp?{bigSrc:d.bigSrc,bigFp:d.bigFp}:null;
const bigOf=b=>b.bigSrc&&b.bigFp&&String(b.cover||'').slice(-32)===b.bigFp?b.bigSrc:b.cover;
async function coverFill(b){if(b.cover)return false;const o=(b.isbn&&await amzCover(b.isbn))||await textCover(b),u=await small(o);covMark(b.id);
  if(!u||b.cover||byId(b.id)!==b)return false;setCover(b,o,u);save();if(b.cid)await proposeCat(b,bigCh(b),true,true);return true}
// Faz fn em cada item, n por vez
async function pool(items,n,fn){let i=0;await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(i<items.length)await fn(items[i++])}))}
// Ao abrir: capas que são link de outro site viram imagem pequena (30 por vez; cada livro tenta uma vez por aparelho).
// A dona do registro ou admin também troca no catálogo, e as outras cópias recebem.
async function thumbFill(){if(!user)return;const k='xiloThumb_'+user.uid;let tried;try{tried=new Set(JSON.parse(localStorage.getItem(k)||'[]'))}catch(e){tried=new Set()}
  const L=S.books.filter(b=>/^https?:/.test(b.cover||'')&&!GCOVER.test(b.cover)&&!tried.has(b.id)).slice(0,30);if(!L.length)return;let ch=false;
  await pool(L,4,async b=>{if(!user||deleting)return;const u=b.cover,c=await small(u);tried.add(b.id);
    if(c.startsWith('data:')&&b.cover===u&&byId(b.id)===b){setCover(b,u,c);ch=true;if(b.cid)await proposeCat(b,bigCh(b),true,true)}});
  localStorage.setItem(k,JSON.stringify([...tried].slice(-2000)));if(ch){save();if(!sheet)render()}}
// Ao abrir: livros antigos que só têm a capa pequena (200 px, sem o link original) ganham o link da capa grande para os stories.
// Tenta, nesta ordem: as fontes pelo ISBN, Amazon pelo ISBN e a busca por título e autor. Capa do Google não vale: sem a
// capa grande ele devolve o aviso "image not available", que o app não distingue (o servidor distingue). Só vale imagem
// com mais de 240 px. A capa que aparece no app não muda. 30 por vez; cada livro tenta uma vez por aparelho.
// A dona do registro ou admin também grava no catálogo, e as outras cópias recebem.
const imgW=u=>within(new Promise(ok=>{const im=new Image();im.referrerPolicy='no-referrer';im.onload=()=>ok(im.naturalWidth);im.onerror=()=>ok(0);im.src=u}),10000,0);
async function bigFind(b){const i=validIsbn13(b.isbn||''),c=[()=>ST.isbnCover(i),async()=>i?(await within(books.byIsbn(i).catch(()=>null),15000,null))?.cover:'',()=>i?amzCover(i):'',()=>textCover(b)];
  for(const f of c){const u=safeU(await f());if(u&&/^https?:/.test(u)&&!GCOVER.test(u)&&await imgW(ST.bigCover(u))>240)return u}return''}
async function bigFill(){if(!user)return;const k='xiloBig_'+user.uid;let tried;try{tried=new Set(JSON.parse(localStorage.getItem(k)||'[]'))}catch(e){tried=new Set()}
  const L=S.books.filter(b=>String(b.cover||'').startsWith('data:')&&bigOf(b)===b.cover&&!tried.has(b.id)).slice(0,30);if(!L.length)return;let ch=false;
  await pool(L,4,async b=>{if(!user||deleting)return;const c=b.cover,u=await bigFind(b);tried.add(b.id);
    if(u&&b.cover===c&&byId(b.id)===b){b.bigSrc=u;b.bigFp=c.slice(-32);ch=true;if(b.cid)await proposeCat(b,{bigSrc:b.bigSrc,bigFp:b.bigFp},true,true)}});
  localStorage.setItem(k,JSON.stringify([...tried].slice(-2000)));if(ch)save()}
async function amzFill(){if(!user)return;const tried=covTried();
  const L=S.books.filter(b=>!b.cover&&!tried.has(b.id)&&!linking.has(b.id)).slice(0,30);if(!L.length)return;let ch=false;
  await pool(L,4,async b=>{if(user&&!deleting&&await coverFill(b))ch=true});if(ch&&!sheet)render()}
// Ao abrir: liga livros antigos ao catálogo; uma vez por dia, traz as correções aprovadas para as cópias
// (o servidor já atualiza as cópias quando o catálogo muda, functions/catalogSync.js; isto cobre o que ele não alcançou)
async function syncCat(){if(!user)return;
  await pool(S.books.filter(b=>!b.cid),4,b=>user&&!deleting&&linkFill(b));
  const k='xiloCat_'+user.uid;if(Date.now()-(+localStorage.getItem(k)||0)<864e5)return;
  const L=S.books.filter(b=>b.cid);let ch=false;
  try{for(let i=0;i<L.length;i+=30){const ids=[...new Set(L.slice(i,i+30).map(b=>b.cid))],g=await getDocs(query(collection(db,'catalog'),where(documentId(),'in',ids)));
      for(const d of g.docs){const c=d.data();for(const b of L)if(b.cid===d.id&&applyCopyPatch(b,c))ch=true}}
    localStorage.setItem(k,String(Date.now()));if(ch){save();render()}}catch(e){console.error(e)}}
// Palavras de busca (kw) do catálogo inteiro (admin, em Admin › Catálogo): refaz as que estiverem diferentes de kwOf.
// Todo registro já nasce com kw (app, seed e servidor); isto fica para manutenção, se a regra de kwOf mudar.
// As regras deixam um admin mudar só o kw sem subir a versão (não reaplica o catálogo nas cópias).
async function kwFill(){const col=collection(db,'catalog');let n=0,last=null;
  for(;;){const g=await getDocs(query(col,orderBy(documentId()),...(last?[startAfter(last)]:[]),limit(300)));
    const w=writeBatch(db);let k=0;for(const d of g.docs){const c=d.data(),kw=kwOf(c.title,c.author);if(JSON.stringify(c.kw||[])!==JSON.stringify(kw)){w.update(d.ref,{kw});k++}}
    if(k){await w.commit();n+=k}
    if(g.docs.length<300)break;last=g.docs[g.docs.length-1]}
  return n}
// Edição de um livro ligado ao catálogo: dono/admin muda direto; os outros mandam sugestão
// quiet: complemento automático (sem aviso). Dona/admin: grava direto e registra no histórico.
// direct: só grava quando é dona/admin (sem mandar sugestão para aprovação)
async function proposeCat(b,ch,quiet,direct){try{const ref=doc(db,'catalog',b.cid),g=await getDoc(ref);if(!g.exists())return;const c=g.data(),d={};if(direct&&c.by!==user.uid&&!isAdmin)return;
    for(const[f,v]of Object.entries(realChanges(c,ch)))d[f]=f==='cover'?safeU(v):v;if(!Object.keys(d).length)return;
    const old=Object.fromEntries(Object.keys(d).map(f=>[f,c[f]??'']));about[b.cid]=undefined;
    if(c.by===user.uid||isAdmin){const v=c.v+1,w=writeBatch(db);w.set(ref,{...d,t:nz(d.title||c.title),kw:kwOf(d.title||c.title,'author' in d?d.author:c.author),v},{merge:true});
      w.set(doc(collection(ref,'history')),histEntry({kind:quiet?'complement':'edit',changes:d,old,v,by:user.uid,byName:meName()}));w.commit().catch(fail);b.cv=v;save();if(!quiet)msg(tr('Catálogo atualizado para todos.'),1)}
    else{setDoc(doc(db,'catEdits',b.cid+'_'+user.uid),{cid:b.cid,owner:c.by,by:user.uid,byName:meName(),title:c.title,changes:d,old,at:Date.now()}).catch(fail);if(!quiet)msg(tr('Correção enviada para aprovação.'),1)}
  }catch(e){console.error(e);if(!quiet)msg(tr('Sem conexão: a correção não foi enviada ao catálogo.'))}}
// Livro sem catálogo e sem capa (importado do Goodreads, por exemplo): se o ISBN não está no catálogo do Xilo,
// busca a edição nas fontes externas, completa o que falta (capa, páginas, editora, ano, idioma) e então liga ao catálogo.
// Sem ISBN, ou sem capa pelo ISBN, a capa vem da busca por título e autor. Ao ligar, a capa nova completa o registro.
// O que a pessoa já tem nunca é trocado. A capa externa fica como link.
const linking=new Set();
async function linkFill(b){if(!user||b.cid||linking.has(b.id))return;linking.add(b.id);try{let x={};
  if(b.isbn&&!b.cover){let inCat=false;try{inCat=!!(await catByIsbn(b.isbn))}catch(e){}
    if(!inCat){const e=await within(books.byIsbn(b.isbn).catch(()=>null),12000,null);
      if(e&&byId(b.id)===b&&!b.cid){const s0=(e.from&&e.from.title)||e.source;
        if(!b.cover&&safeU(e.cover)){const o=safeU(e.cover),u=await small(o);if(!b.cover)setCover(b,o,u)}if(!b.pages&&e.pages>0){b.pages=e.pages;if(b.status==='read')b.page=b.pages}
        const det=cleanDetails({sub:e.subtitle,pub:e.publisher,pyear:e.year,lang:e.language,ed:''});for(const k of DETAIL_FIELDS)if(!b[k]&&det[k])b[k]=det[k];
        x={desc:e.description,src:s0&&s0.p?{p:s0.p,k:s0.kind||'',id:s0.id||''}:undefined,imp:importSnapshot(e)}}}
  }
  // Liga já (assim o livro entra no catálogo mesmo que o app feche); a capa que faltar vem depois e completa o registro
  if(byId(b.id)!==b)return;await linkCat(b,b.isbn||'',x);if(!b.cover&&byId(b.id)===b)await coverFill(b)}catch(e){console.error(e)}finally{linking.delete(b.id)}}
// Livro sem ISBN que ganha um ao editar: um registro só por edição. Se já existe outro registro com esse ISBN, o livro passa
// para ele; senão o próprio registro do livro ganha o ISBN (com as outras mudanças da edição), e a capa que faltar vem pelo ISBN.
async function addIsbn(b,isbn,ch){b.isbn=isbn;let g=null;try{g=await catByIsbn(isbn)}catch(e){console.error(e)}
  if(!b.cid||(g&&g.id!==b.cid)){if(b.cid){delete b.cid;delete b.cv}await linkFill(b)}
  else{// O ISBN é da edição: se o registro já tem outro, este é outra edição e a cópia vai para o registro dela
    let ci='';try{const r=await getDoc(doc(db,'catalog',b.cid));ci=r.exists()?validIsbn13(r.data().isbn||''):''}catch(e){console.error(e)}
    if(ci&&ci!==isbn){delete b.cid;delete b.cv;await linkFill(b);save();if(!sheet||sheet===b.id)render();return}
    const add={...ch,isbn,isbn10:isbn13to10(isbn)};
    if(!b.cover){const e=await within(books.byIsbn(isbn).catch(()=>null),12000,null),u=(e&&safeU(e.cover))||await amzCover(isbn);if(u&&!b.cover){b.cover=u;add.cover=u}}
    await proposeCat(b,add,true)}
  save();if(!sheet||sheet===b.id)render()}
// ---------- Admin: catálogo sem capa ----------
// Lista os registros do catálogo sem capa. "Buscar nas fontes" tenta de novo as fontes externas, um por vez: pelo ISBN (e a Amazon) e, sem capa assim, pelo título e autor.
// Para o resto, os links abrem a busca no Skoob (pelo Google: o Skoob não tem busca por link) e na Amazon; a pessoa
// copia o endereço da imagem e cola no campo. Grava como admin: a versão sobe, fica no histórico e as cópias das
// pessoas recebem a capa na sincronização diária (as do próprio admin, na hora).
// ncv: { list: null (carregando) | [{id, title, author, isbn}], run: null | {i, n, ok}, busy: {id: true} }
let ncv=null;const NCV_MAX=200;
async function openNoCover(from){ncv={list:null,run:null,busy:{},from:from||(ncv&&ncv.from)||''};sheet='nocov';arm=null;render();
  try{const g=await getDocs(query(collection(db,'catalog'),where('cover','==',''),limit(NCV_MAX)));if(!ncv)return;
    ncv.list=g.docs.map(d=>{const c=d.data();return{id:d.id,title:c.title||'',author:c.author||'',isbn:c.isbn||''}}).sort((a,b)=>a.title.localeCompare(b.title,'pt'))}
  catch(e){console.error(e);if(ncv)ncv.list=[];msg(tr('Não consegui carregar o catálogo.'))}
  if(sheet==='nocov')renderSheet()}
// Grava a capa no registro (só se ele ainda estiver sem capa) e nas cópias do próprio admin
async function setCatCover(id,url,kind,orig){const ref=doc(db,'catalog',id),g=await getDoc(ref);if(!g.exists())return false;const c=g.data();if(c.cover)return true;
  const v=c.v+1,w=writeBatch(db),big=orig&&orig!==url&&url.startsWith('data:')&&/^https?:/.test(orig)?{bigSrc:orig,bigFp:url.slice(-32)}:{};w.update(ref,{cover:url,...big,v});
  w.set(doc(collection(ref,'history')),histEntry({kind,changes:{cover:url,...big},old:{cover:''},v,by:user.uid,byName:meName()}));await w.commit();
  let ch=false;for(const b of S.books)if(b.cid===id&&applyCopyPatch(b,{...c,cover:url,...big,v},c))ch=true;if(ch)save();return true}
const ncvDrop=id=>{if(ncv&&ncv.list)ncv.list=ncv.list.filter(x=>x.id!==id)};
// Liga ao catálogo, pelo servidor, as cópias de todas as bibliotecas que ficaram fora dele (functions/index.js, linkCopies)
async function ncvLink(){if(!ncv||ncv.linking||!isAdmin)return;ncv.linking=true;renderSheet();
  try{const r=(await callFn('linkCopies',{},300000))||{};
    msg(r.linked===1?tr('1 livro ligado ao catálogo.'):tr('{n} livros ligados ao catálogo.',{n:r.linked||0}),1);if(sheet==='nocov'){await openNoCover();return}}
  catch(e){console.error(e);msg(tr('Não foi possível ligar os livros. Tente de novo.'))}
  finally{if(ncv){ncv.linking=false;if(sheet==='nocov')renderSheet()}}}
async function ncvAuto(){if(!ncv||!ncv.list||ncv.run)return;const L=[...ncv.list];ncv.run={i:0,n:L.length,ok:0};renderSheet();
  for(const x of L){if(!ncv||sheet!=='nocov'||!user)break;
    try{let u='';if(x.isbn){const e=await within(books.byIsbn(x.isbn).catch(()=>null),12000,null);u=(e&&safeU(e.cover))||await amzCover(x.isbn)}
      if(!u)u=await textCover(x);const o=u;u=await small(u);
      if(u&&await setCatCover(x.id,u,'complement',o)){ncv.run.ok++;ncvDrop(x.id)}}catch(e){console.error('[capa]',x.id,e)}
    if(ncv&&ncv.run){ncv.run.i++;if(sheet==='nocov')renderSheet()}}
  if(ncv&&ncv.run){const{ok,n}=ncv.run;ncv.run=null;if(sheet==='nocov')renderSheet();msg(tr('Capas encontradas: {a} de {b}.',{a:ok,b:n}),1)}}
// Capa colada: confere se a imagem abre e guarda uma cópia pequena quando o site permite (senão fica o link)
function ncvPaste(id,u){u=(u||'').trim();if(!u||!ncv||ncv.busy[id])return;
  if(!/^https?:\/\//i.test(u)||!safeU(u)){msg(tr('Cole um link que comece com http:// ou https://.'));return}
  ncv.busy[id]=true;const done=()=>{if(ncv)delete ncv.busy[id]},im=new Image();im.referrerPolicy='no-referrer';
  im.onerror=()=>{done();msg(pageLink(u))};
  im.onload=async()=>{try{const c=GCOVER.test(u)?u:await cacheCover(u);if(await setCatCover(id,c,'edit',u)){ncvDrop(id);msg(tr('Catálogo atualizado para todos.'),1)}}
    catch(e){console.error(e);msg(tr('Não foi possível salvar. Verifique a conexão.'))}finally{done();if(sheet==='nocov')renderSheet()}};im.src=u}
// ---------- Painel admin (public/js/admin.js) ----------
// Números, pessoas e listas do catálogo vêm do servidor (adminData, só para admins); denúncias, importações e
// registros do catálogo o app lê direto (as regras só deixam admins lerem denúncias e importações).
let adm=null,admLinking=false,admT=0;
// Chama uma Cloud Function (functions/index.js) e devolve o resultado
let fnsMod=null;
async function callFn(name,data,timeout=120000){if(!fnsMod){const m=await import("https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js"),f=m.getFunctions(app,'us-central1');if(EMU)m.connectFunctionsEmulator(f,'127.0.0.1',5001);fnsMod={m,f}}
  return(await fnsMod.m.httpsCallable(fnsMod.f,name,{timeout})(data)).data}
const admDraw=()=>{if(sheet==='admin')renderSheet()};
function openAdmin(view){if(!isAdmin)return;if(!adm){adm={view:'home',data:null,err:'',pq:'',pmode:'new',bq:'',cq:'',cres:null,reports:null,imports:null,rec:null,recFrom:'home',arm:null};admLoad()}
  sheet='admin';arm=null;if(view)admGo(view);else render()}
async function admLoad(){if(!adm)return;adm.err='';adm.data=null;admDraw();
  try{const d=await callFn('adminData',{op:'overview'});if(adm)adm.data=d}
  catch(e){console.error('[admin]',e);if(adm)adm.err=tr('Não consegui carregar o painel.')+' ('+[e.code,e.message].filter(Boolean).join(': ').slice(0,300)+')'}admDraw()}
async function admReports(){adm.reports=null;admDraw();
  try{const g=await getDocs(query(collection(db,'reports'),orderBy('at','desc'),limit(100))),L=g.docs.map(d=>({...d.data(),id:d.id})),names={};
    await Promise.all([...new Set(L.map(r=>r.by))].map(async u=>{try{const p=await getDoc(doc(db,'profiles',u));names[u]=p.exists()?p.data().name||'':''}catch(e){}}));
    if(adm)adm.reports=L.map(r=>({...r,byName:names[r.by]||''}))}
  catch(e){console.error('[admin]',e);if(adm)adm.reports=[];msg(tr('Não consegui carregar as denúncias.'))}admDraw()}
async function admImports(){adm.imports=null;admDraw();
  try{const g=await getDocs(query(collection(db,'importLog'),orderBy('at','desc'),limit(50)));if(adm)adm.imports=g.docs.map(d=>d.data())}
  catch(e){console.error('[admin]',e);if(adm)adm.imports=[];msg(tr('Não consegui carregar as importações.'))}admDraw()}
function admGo(v){if(!adm)return;adm.arm=null;
  if(v==='edits'){openNotif();render();return}
  if(v==='new'){adm.pmode='new';v='people'}
  adm.view=v;if(v==='reports')admReports();else if(v==='imports')admImports();render()}
// Registro do catálogo: dados, histórico e quantas pessoas têm o livro (servidor)
async function admRec(id){if(!adm||!id)return;if(adm.view!=='rec')adm.recFrom=adm.view;adm.view='rec';const R=adm.rec={id,c:null,hist:null,copies:null,form:{},busy:false,arm:false};render();
  try{const ref=doc(db,'catalog',id),g=await getDoc(ref);if(adm.rec!==R)return;
    if(!g.exists()){R.err=tr('Este registro não existe mais no catálogo.');admDraw();return}
    R.c=g.data();const c=R.c;R.form={title:c.title||'',author:c.author||'',isbn:c.isbn||'',pages:c.pages||'',cover:String(c.cover||'').startsWith('data:')?'':c.cover||''};admDraw();
    getDocs(query(collection(ref,'history'),orderBy('at','desc'),limit(30))).then(h=>{R.hist=h.docs.map(d=>d.data());admDraw()}).catch(e=>{console.error(e);R.hist=[];admDraw()});
    callFn('adminData',{op:'copies',cid:id}).then(r=>{R.copies=r.copies;admDraw()}).catch(e=>{console.error(e)})}
  catch(e){console.error('[admin]',e);R.err=tr('Não consegui abrir o registro.');admDraw()}}
async function admSave(){const R=adm&&adm.rec;if(!R||!R.c||R.busy)return;const ch=recChanges(R.c,R.form);
  if(!ch){msg(tr('Confira os campos: título obrigatório, ISBN com 10 ou 13 dígitos, capa com link http(s).'));return}
  if(!Object.keys(ch).length){msg(tr('Nada mudou.'));return}
  R.busy=true;admDraw();
  try{if(ch.isbn){const o=await getDocs(query(collection(db,'catalog'),where('isbn','==',ch.isbn),limit(2)));if(o.docs.some(d=>d.id!==R.id)){msg(tr('Outro registro do catálogo já tem esse ISBN.'));return}}
    if(ch.cover&&/^https?:/.test(ch.cover)){const o=ch.cover,sm=await small(o);if(sm){ch.cover=sm;if(sm!==o&&sm.startsWith('data:'))Object.assign(ch,{bigSrc:o,bigFp:sm.slice(-32)})}}
    const ref=doc(db,'catalog',R.id),g=await getDoc(ref);if(!g.exists())throw new Error('sumiu');const c=g.data(),v=c.v+1,old={};for(const k in ch)old[k]=c[k]??'';
    const w=writeBatch(db);w.set(ref,{...ch,t:nz(ch.title||c.title),kw:kwOf(ch.title||c.title,'author' in ch?ch.author:c.author),v},{merge:true});
    w.set(doc(collection(ref,'history')),histEntry({kind:'edit',changes:ch,old,v,by:user.uid,byName:meName()}));await w.commit();about[R.id]=undefined;
    let mine=false;for(const b of S.books)if(b.cid===R.id&&applyCopyPatch(b,{...c,...ch,v},c,{force:true}))mine=true;if(mine)save();
    if(adm.data){const it=x=>x.id!==R.id;if(ch.cover)adm.data.noCover=adm.data.noCover.filter(it);if(ch.isbn)adm.data.noIsbn=adm.data.noIsbn.filter(it)}
    msg(tr('Registro salvo. As cópias das pessoas recebem a mudança.'),1);if(adm.rec===R)await admRec(R.id);return}
  catch(e){console.error('[admin]',e);msg(tr('Não foi possível salvar. Verifique a conexão.'))}
  finally{R.busy=false;admDraw()}}
// Atualizar capa pelo ISBN: o servidor procura a capa grande pelo ISBN e troca a do registro (functions/index.js, refreshCover)
async function admCover(){const R=adm&&adm.rec;if(!R||!R.c||R.cbusy)return;R.cbusy=true;admDraw();
  try{const r=await callFn('refreshCover',{cid:R.id})||{};
    if(!r.found){msg(tr('Não achei capa pelo ISBN nas fontes.'));return}
    if(r.same){msg(tr('A capa já é a encontrada pelo ISBN.'));return}
    const c=R.c;let mine=false;for(const b of S.books)if(b.cid===R.id&&applyCopyPatch(b,{...c,cover:r.cover,bigSrc:r.bigSrc,bigFp:r.cover.slice(-32),v:(c.v||1)+1},c,{force:true}))mine=true;if(mine)save();
    if(adm.data)adm.data.noCover=adm.data.noCover.filter(x=>x.id!==R.id);
    msg(tr('Capa atualizada ({s}). As cópias das pessoas recebem a mudança.',{s:r.src}),1);if(adm.rec===R)await admRec(R.id);return}
  catch(e){console.error('[admin]',e);msg(e.code==='functions/failed-precondition'?tr('O ISBN do registro não é válido.'):tr('Não foi possível atualizar a capa. Tente de novo.'))}
  finally{R.cbusy=false;admDraw()}}
// Apagar do catálogo: só registro que ninguém tem (o servidor contou as cópias)
async function admDel(){const R=adm&&adm.rec;if(!R||R.copies!==0)return;if(!R.arm){R.arm=true;admDraw();return}
  try{const n=(await callFn('adminData',{op:'copies',cid:R.id})).copies;if(n){R.copies=n;R.arm=false;admDraw();msg(tr('Alguém tem este livro agora; o registro ficou.'));return}
    await deleteDoc(doc(db,'catalog',R.id));
    if(adm.data){const it=x=>x.id!==R.id;adm.data.noCover=adm.data.noCover.filter(it);adm.data.noIsbn=adm.data.noIsbn.filter(it)}
    if(Array.isArray(adm.cres))adm.cres=adm.cres.filter(x=>x.id!==R.id);
    adm.view=adm.recFrom||'home';adm.rec=null;msg(tr('Registro apagado do catálogo.'),1);render()}
  catch(e){console.error('[admin]',e);msg(tr('Não foi possível apagar.'))}}
async function admResolve(id){if(!adm||!adm.reports)return;if(adm.arm!==id){adm.arm=id;admDraw();return}
  try{await deleteDoc(doc(db,'reports',id));adm.reports=adm.reports.filter(r=>r.id!==id);adm.arm=null;if(adm.data)adm.data.stats.reports=Math.max(0,adm.data.stats.reports-1);msg(tr('Denúncia resolvida.'),1);admDraw()}
  catch(e){console.error('[admin]',e);msg(tr('Não foi possível resolver.'))}}
async function admLink(){if(admLinking)return;admLinking=true;admDraw();
  try{const r=await callFn('linkCopies',{},300000)||{};msg(r.linked===1?tr('1 livro ligado ao catálogo.'):tr('{n} livros ligados ao catálogo.',{n:r.linked||0}),1);admLoad()}
  catch(e){console.error(e);msg(tr('Não foi possível ligar os livros. Tente de novo.'))}
  finally{admLinking=false;admDraw()}}
// Busca no catálogo do painel (mesma busca do app: ISBN exato, ou título e autor)
function admSearch(q){clearTimeout(admT);const n=q.trim();if(nz(n).length<3&&!validIsbn13(n)){adm.cres=null;admDraw();return}
  admT=setTimeout(async()=>{if(!adm)return;adm.cres='busy';admDraw();const isb=validIsbn13(n),r=await catSearch(n,isb);if(!adm||adm.cq!==q)return;
    adm.cres=r.map(x=>({id:x.cid,title:x.title,author:x.author,isbn:x.isbn}));admDraw()},350)}
// Redesenha a folha sem perder o foco do campo de busca
function admType(a){renderSheet();const i=$(`[data-a="${a}"]`);if(i){i.focus();const n=i.value.length;try{i.setSelectionRange(n,n)}catch(e){}}}
function ncvSheet(){const p=ncv,back=p.from==='admin'?`<button class="lnk" style="margin:0 0 10px" data-a="admopen">‹ ${tr('Painel admin')}</button>`:`<button class="lnk" style="margin:0 0 10px" data-a="settings">‹ ${tr('Configurações')}</button>`,L=p.list;
  const q=x=>encodeURIComponent(x),lk=(h,t)=>`<a class="lnk" href="${h}" target="_blank" rel="noopener">${t}</a>`;
  const item=x=>`<div style="padding:12px 0;border-top:1px solid var(--line)"><div class="bt">${esc(x.title)}</div><div class="ba">${esc(x.author)}${x.isbn?' · ISBN '+esc(x.isbn):''}</div>
    <div style="display:flex;gap:16px;margin:6px 0">${lk('https://www.google.com/search?q='+q('site:skoob.com.br '+x.title+' '+x.author),tr('Procurar no Skoob'))}${lk('https://www.amazon.com.br/s?i=stripbooks&k='+q(x.isbn||x.title+' '+x.author),tr('Procurar na Amazon'))}</div>
    <input data-a="ncurl" data-id="${esc(x.id)}" inputmode="url" placeholder="${tr('Cole o endereço da imagem')}"${p.busy[x.id]?' disabled':''}></div>`;
  const nIsbn=L?L.length:0;
  return`<div class="sh" data-a="close"><div>${back}<h2>${tr('Catálogo sem capa')}</h2>
  <button class="btn ghost" data-a="ncvlink"${p.linking||p.run?' disabled':''}>${p.linking?tr('Ligando…'):tr('Ligar livros fora do catálogo')}</button>
  <p class="ba" style="margin:4px 0 14px">${tr('Livros que ficaram fora do catálogo (de qualquer pessoa) entram nele e passam a aparecer aqui se não tiverem capa.')}</p>
  ${L===null?`<p class="ba">${tr('Carregando…')}</p>`:!L.length?`<p class="ba">${tr('Todos os livros do catálogo têm capa.')}</p>`:`
  <p class="ba" style="margin:-4px 0 10px">${L.length>=NCV_MAX?tr('Mostrando os primeiros {n} livros sem capa.',{n:L.length}):L.length===1?tr('1 livro sem capa.'):tr('{n} livros sem capa.',{n:L.length})} ${tr('A capa salva aqui vale para todos que têm o livro.')}</p>
  ${nIsbn?`<button class="btn ghost" data-a="ncvauto"${p.run?' disabled':''}>${p.run?tr('Buscando… {a} de {b}',{a:p.run.i,b:p.run.n}):tr('Buscar nas fontes ({n})',{n:nIsbn})}</button>`:''}
  <p class="ba" style="margin:12px 0 0">${tr('Para os outros: abra a busca, toque e segure na capa (no computador, botão direito), copie o endereço da imagem e cole no campo.')}</p>
  ${L.map(item).join('')}`}
  </div></div>`}
// ---------- Importar dados (Goodreads) ----------
// Página com o passo a passo da exportação no Goodreads e o envio do CSV. O arquivo é lido no aparelho (js/books/goodreads.js).
// imp: { step: 'help' | 'preview' | 'done', back, name, plan: {add, skip}, shelves, lists, err, n }
let imp=null,impRun=false;
function openImport(back){imp={step:'help',back:back||null,err:''};sheet='imp';arm=null}
function impFile(f){if(!f||!imp)return;if(f.size>20e6){imp.err=tr('Arquivo grande demais.');renderSheet();return}
  const r=new FileReader();r.onerror=()=>{imp.err=tr('Não consegui ler o arquivo.');renderSheet()};
  r.onload=()=>{if(!imp)return;const g=parseGoodreads(r.result);
    if(g.error){imp.err=tr(g.error==='empty'?'O arquivo está vazio.':'Este arquivo não parece a exportação do Goodreads. Use o goodreads_library_export.csv.');renderSheet();return}
    const plan=planImport(g.items,S.books),used=new Set(plan.add.flatMap(it=>it.shelves));
    Object.assign(imp,{step:'preview',name:f.name,plan,shelves:g.shelves.filter(s=>used.has(s)),lists:true,err:''});renderSheet()};
  r.readAsText(f)}
function impGo(){const p=imp;if(!p||!p.plan||!p.plan.add.length)return;
  const add=p.plan.add,ids=importIds(add,S.books.map(b=>b.id)),t=today();
  const nb=add.map((it,i)=>toBook(it,{id:ids[i],today:t,unknown:tr('Autor desconhecido')}));
  add.forEach((it,i)=>{if(it.note)S.notes[nb[i].id]=it.note});
  if(p.lists){const by=new Map(S.lists.map(L=>[nz(L.name),L]));let at=Date.now();
    add.forEach((it,i)=>{for(const s of it.shelves){let L=by.get(nz(s));if(!L){L={id:newListId(at),name:s,priv:false,at:at++,books:[]};S.lists.push(L);by.set(nz(s),L)}if(!hasBook(L,nb[i].id))L.books.push(nb[i].id)}})}
  S.books=[...nb,...S.books].sort((a,b)=>b.id-a.id);save();
  imp={step:'done',back:p.back,n:nb.length,lists:p.lists?p.shelves.length:0};renderSheet();fillImported(nb.map(b=>b.id));
  // Registro da importação: aparece no painel admin e o servidor avisa os admins por push (functions/index.js, onImportLog)
  setDoc(doc(collection(db,'importLog')),importLog({by:user.uid,byName:meName(),n:nb.length,lists:imp.lists})).catch(e=>console.warn('[importação]',e))}
// Em segundo plano, um por vez: capa, detalhes e catálogo dos livros importados (o que faltar continua ao abrir o app, 30 por vez)
async function fillImported(ids){if(impRun)return;impRun=true;let n=0;
  try{await pool(ids,4,async id=>{if(!user||deleting)return;const b=byId(id);if(!b||b.cid)return;await linkFill(b);if(++n%15===0&&!sheet)render()})}
  finally{impRun=false;if(!sheet)render()}}
function impSheet(){const p=imp,back=p.back==='settings'?`<button class="lnk" style="margin:0 0 10px" data-a="settings">‹ ${tr('Configurações')}</button>`:'';
  const GR='https://www.goodreads.com/review/import';
  if(p.step==='done')return`<div class="sh" data-a="close"><div>${back}<h2>${tr('Importar dados')}</h2>
    <p style="font-size:17px;font-weight:700;margin:6px 0">✓ ${p.n===1?tr('1 livro importado.'):tr('{n} livros importados.',{n:p.n})}</p>
    ${p.lists?`<p class="ba">${p.lists===1?tr('1 estante virou lista.'):tr('{n} estantes viraram listas.',{n:p.lists})}</p>`:''}
    <p class="ba">${tr('As capas e os detalhes das edições são buscados aos poucos, em segundo plano. Deixe o app aberto um pouco; o que faltar continua da próxima vez.')}</p>
    <button class="btn" data-a="impok">${tr('Ver minha biblioteca')}</button></div></div>`;
  if(p.step==='preview'){const A=p.plan.add,c=countStatus(A),sk=p.plan.skip.length;
    const chip=(n,t)=>n?`<span class="chip" style="cursor:default">${t}: <b>${n}</b></span>`:'';
    return`<div class="sh" data-a="close"><div>${back}<h2>${tr('Importar dados')}</h2>
    <p class="ba" style="margin:-4px 0 10px">${esc(p.name)}</p>
    ${A.length?`<p style="font-weight:700;margin:0 0 8px">${A.length===1?tr('1 livro para importar'):tr('{n} livros para importar',{n:A.length})}</p>
    <div class="chips flat">${chip(c.read,tr('Lidos'))}${chip(c.reading,tr('Lendo'))}${chip(c.want,tr('Quero ler'))}${chip(c.dropped,tr('Abandonados'))}</div>`
    :`<p class="empty">${tr('Todos os livros deste arquivo já estão na sua biblioteca.')}</p>`}
    ${sk&&A.length?`<p class="ba">${sk===1?tr('1 livro já está na sua biblioteca e será pulado.'):tr('{n} livros já estão na sua biblioteca e serão pulados.',{n:sk})}</p>`:''}
    ${A.length?`<p class="ba">${tr('Vêm junto: estrelas, datas de leitura, releituras e formato. A resenha e as notas privadas do Goodreads vão para as Notas do livro, que só você vê.')}</p>
    ${p.shelves.length?`<label>${tr('Estantes do Goodreads')}</label><button class="chip ${p.lists?'on':''}" data-a="impls" aria-pressed="${p.lists}">${p.lists?'✓ ':''}${tr('Criar listas a partir das estantes')}</button>
      <p class="ba" style="margin:6px 0 0">${p.shelves.slice(0,12).map(esc).join(', ')}${p.shelves.length>12?'…':''}</p>`:''}
    <button class="btn" data-a="impgo">${A.length===1?tr('Importar 1 livro'):tr('Importar {n} livros',{n:A.length})}</button>`:''}
    <button class="btn ghost" data-a="impre">${tr('Escolher outro arquivo')}</button></div></div>`}
  const st=(n,t)=>`<li style="margin:0 0 10px">${t}</li>`;
  return`<div class="sh" data-a="close"><div>${back}<h2>${tr('Importar dados')}</h2>
  <p class="ba" style="margin:-4px 0 14px">${tr('Traga sua biblioteca do Goodreads: livros, estantes, estrelas, notas e datas de leitura.')}</p>
  <h3 class="sth">${tr('1. Exporte do Goodreads')}</h3>
  <ol style="padding-left:20px;margin:6px 0 4px;line-height:1.45">
  ${st(1,tr('Entre em {s} pelo navegador, no computador ou no celular. O app do Goodreads não exporta.',{s:'<b>goodreads.com</b>'}))}
  ${st(2,tr('Abra {a} e, na coluna da esquerda, em {b}, toque em {c}.',{a:'<b>My Books</b>',b:'<b>Tools</b>',c:'<b>Import and export</b>'}))}
  ${st(3,tr('Toque em {a}. O Goodreads prepara o arquivo, o que pode levar alguns minutos (recarregue a página).',{a:'<b>Export Library</b>'}))}
  ${st(4,tr('Quando aparecer o link {a}, toque nele para baixar o arquivo {f}.',{a:'<b>Your export from…</b>',f:'<b>goodreads_library_export.csv</b>'}))}
  </ol>
  <a class="lnk" style="margin:0 0 6px" href="${GR}" target="_blank" rel="noopener">${tr('Abrir a página de exportação do Goodreads')} ›</a>
  <h3 class="sth">${tr('2. Envie o arquivo aqui')}</h3>
  <label class="btn tc"><input type="file" accept=".csv,text/csv" data-a="impfile" hidden>${tr('Escolher arquivo CSV')}</label>
  <p id="imperr" role="alert" style="color:#c0392b;margin:8px 0 0;min-height:1em">${esc(p.err||'')}</p>
  <p class="ba" style="margin:4px 0 0">${tr('O arquivo é lido no seu aparelho. Livros que você já tem são pulados, então dá para importar de novo sem duplicar.')}</p>
  </div></div>`}
// ---------- Seus dados (LGPD) ----------
async function exportMine(){if(!user)return;try{
  const[pr,lo,lb,bl,rp,dv]=await Promise.all([getDoc(doc(db,'profiles',user.uid)),getDocs(query(collection(db,'loans'),where('owner','==',user.uid))),getDocs(query(collection(db,'loans'),where('borrower','==',user.uid))),getDocs(collection(db,'users',user.uid,'blocked')),getDocs(query(collection(db,'reports'),where('by','==',user.uid))),getDocs(collection(db,'users',user.uid,'devices'))]);
  const data=exportData({user,profile:pr.exists()?pr.data():null,links:myLinks,goal:S.goal,yg:S.yg,books:S.books,sessions:S.sessions,notes:S.notes,lists:S.lists,friends:S.friends,loans:[...lo.docs,...lb.docs].map(d=>d.data()),
    blocked:bl.docs.map(d=>({uid:d.id,name:d.data().name||''})),reports:rp.docs.map(d=>d.data()),devices:dv.docs.map(d=>d.data())});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=`xilo-meus-dados-${today()}.json`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);msg(tr('Seus dados foram baixados.'),1)}catch(e){fail(e)}}
// Exclusão: confirma o login, anonimiza o catálogo, apaga o resto e por fim o login. Tudo pelo app (plano sem servidor).
// Se parar no meio, dá para tentar de novo: cada passo consulta o que ainda existe.
async function deleteAccount(){if(!user||delBusy||!confirmOk(dconf))return;
  if(!navigator.onLine){msg(tr('Sem conexão. Conecte-se para excluir a conta.'));return}
  const dpw=($('#dpw')||{}).value||'';if(!isGoogleUser()&&!dpw){msg(tr('Digite sua senha para confirmar.'));return}
  const uid=user.uid,step=t=>{delStep=t;if(sheet==='delacct')renderSheet()};delBusy=true;step(tr('Confirme o login…'));
  try{if(isGoogleUser())await reauthenticateWithPopup(auth.currentUser,new GoogleAuthProvider());else await reauthenticateWithCredential(auth.currentUser,EmailAuthProvider.credential(user.email,dpw))}catch(e){console.error(e);delBusy=false;step('');msg(tr(['auth/invalid-credential','auth/wrong-password'].includes(e.code)?'Senha incorreta. Nada foi apagado.':'Não foi possível confirmar o login. Nada foi apagado.'));return}
  deleting=true;const ops=[],run=async()=>{for(const c of chunks(ops)){const w=writeBatch(db);c.forEach(f=>f(w));await w.commit()}ops.length=0};
  try{
    step(tr('Tirando seu nome do catálogo…'));
    const an=await Promise.all([query(collection(db,'catalog'),where('by','==',uid)),query(collectionGroup(db,'history'),where('by','==',uid)),query(collectionGroup(db,'history'),where('from','==',uid)),query(collectionGroup(db,'imports'),where('by','==',uid))].map(q=>getDocs(q)));
    const seen=new Set();for(const g of an)for(const d of g.docs){if(seen.has(d.ref.path))continue;seen.add(d.ref.path);const p=anonPatch(d.data(),uid);if(p)ops.push(w=>w.update(d.ref,p))}
    await run();
    step(tr('Apagando amizades, pedidos, empréstimos e sugestões…'));
    const del=await Promise.all([query(collection(db,'catEdits'),where('by','==',uid)),query(collection(db,'catEdits'),where('owner','==',uid)),query(collection(db,'loans'),where('owner','==',uid)),query(collection(db,'loans'),where('borrower','==',uid)),query(collection(db,'requests'),where('from','==',uid)),query(collection(db,'requests'),where('to','==',uid)),query(collection(db,'reports'),where('by','==',uid)),query(collection(db,'importLog'),where('by','==',uid))].map(q=>getDocs(q)));
    for(const g of del)for(const d of g.docs)ops.push(w=>w.delete(d.ref));
    for(const d of (await getDocs(collection(db,'users',uid,'friends'))).docs)ops.push(w=>w.delete(doc(db,'users',d.id,'friends',uid)));
    await run();
    step(tr('Apagando sua biblioteca…'));
    await dropAvatar(uid);
    if(pushOn())try{const m=await msgSdk();await m.deleteToken(m.getMessaging(app))}catch(e){}
    for(const c of ['books','sessions','notes','friends','lists','plists','shared','blocked','devices','prefs'])for(const d of (await getDocs(collection(db,'users',uid,c))).docs)ops.push(w=>w.delete(d.ref));
    ops.push(w=>w.delete(doc(db,'users',uid)),w=>w.delete(doc(db,'profiles',uid)));
    await run();
    step(tr('Excluindo o login…'));
    await deleteUser(auth.currentUser);
    try{await terminate(db);await clearIndexedDbPersistence(db)}catch(e){console.warn(e)}
    try{localStorage.clear();sessionStorage.clear();sessionStorage.setItem('xiloBye','1')}catch(e){}
    location.replace(location.pathname)}
  catch(e){console.error('[exclusão]',e);delBusy=false;step('');msg(tr('A exclusão parou no meio. Toque em Excluir de novo para continuar.'))}}
async function loadEdits(){if(!user)return;try{const col=collection(db,'catEdits');
    const g=await getDocs(isAdmin?query(col,limit(50)):query(col,where('owner','==',user.uid),limit(50)));
    cedits=g.docs.map(d=>({...d.data(),id:d.id})).filter(e=>e.by!==user.uid).sort((a,b)=>a.at-b.at);
    if(cedits.length&&!editsNoted){editsNoted=true;msg(cedits.length===1?tr('1 correção do catálogo esperando sua aprovação no Perfil.'):tr('{n} correções do catálogo esperando sua aprovação no Perfil.',{n:cedits.length}),1)}
    notifUI();if(tab==='friends'&&!fview)render()}catch(e){console.error(e)}}
async function approveEdit(id){const e=cedits.find(x=>x.id===id);if(!e)return;
  try{const ref=doc(db,'catalog',e.cid),g=await getDoc(ref);if(!g.exists()){rejectEdit(id);return}
    const c=g.data(),v=c.v+1,ch={...e.changes};if('cover' in ch)ch.cover=safeU(ch.cover);
    const w=writeBatch(db);w.set(ref,{...ch,t:nz(ch.title||c.title),kw:kwOf(ch.title||c.title,'author' in ch?ch.author:c.author),v},{merge:true});w.delete(doc(db,'catEdits',id));w.set(doc(collection(ref,'history')),histEntry({kind:'approve',changes:ch,old:e.old||{},v,by:user.uid,byName:meName(),from:e.by}));w.commit().catch(fail);about[e.cid]=undefined;
    for(const b of S.books)if(b.cid===e.cid)applyCopyPatch(b,{...c,...ch,v},c,{force:true});save();
    cedits=cedits.filter(x=>x!==e);msg(tr('Correção aprovada.'),1);render()}catch(err){fail(err)}}
function rejectEdit(id){deleteDoc(doc(db,'catEdits',id)).catch(fail);cedits=cedits.filter(x=>x.id!==id);render()}
// Seção recolhível (mesmo visual das seções da ficha do livro)
const secH=(k,title,hint,body)=>`<div class="sec"><button class="sum" data-a="sec" data-v="${k}" aria-expanded="${!!secOpen[k]}"><span>${title}</span><span class="ba">${secOpen[k]?'':hint}</span><i aria-hidden="true">›</i></button>${secOpen[k]?`<div class="secb">${body()}</div>`:''}</div>`;
// Detalhes da edição: subtítulo, editora, ano, edição, idioma, ISBN e descrição
const gnames=l=>(l||[]).map(k=>genreName(k,LG)).filter(Boolean).join(', ');
const detHint=d=>esc([d.pub,d.pyear||'',d.ed].filter(Boolean).join(' · '));
// Gêneros: lista fixa, até 3 por livro
const genHTML=d=>{const on=d.gen||[];return`<label>${tr('Gêneros')} <span class="ba" style="font-weight:500">· ${tr('até {n}',{n:MAX_GENRES})}</span></label><div class="chips flat">${sortedGenres(LG).map(g=>`<button type="button" class="chip ${on.includes(g.k)?'on':''}" data-a="dg" data-v="${g.k}" aria-pressed="${on.includes(g.k)}">${esc(g[LG]||g.pt)}</button>`).join('')}</div>`};
const fld=(f,label,v,extra='')=>`<div style="min-width:0;flex:${f==='pyear'||f==='lang'?1:2}"><label for="f-${f}">${label}</label><input id="f-${f}" data-f="${f}" value="${esc(v??'')}" ${extra}></div>`;
const detHTML=(d,o)=>`<label for="f-sub" style="margin-top:6px">${tr('Subtítulo')}</label><input id="f-sub" data-f="sub" value="${esc(d.sub||'')}">
  <div class="hrow">${fld('pub',tr('Editora'),d.pub)}${fld('pyear',tr('Ano'),d.pyear||'','type="number" inputmode="numeric" min="0" max="2100"')}</div>
  <div class="hrow">${fld('ed',tr('Edição'),d.ed,`placeholder="${tr('Ex.: 2ª ed., bolso, ebook')}"`)}${fld('lang',tr('Idioma'),d.lang,'placeholder="pt"')}</div>
  ${o.isbn?`<label for="f-isbn">ISBN</label><input id="f-isbn" data-f="isbn" inputmode="numeric" placeholder="${tr('ISBN-10 ou ISBN-13')}" value="${esc(d.isbn||'')}">`:d.isbn?`<p class="ba" style="margin-top:12px">ISBN ${esc(d.isbn)}</p>`:''}
  ${genHTML(d)}
  ${o.desc?`<label for="f-desc">${tr('Descrição')}</label><textarea id="f-desc" data-f="desc" maxlength="5000">${esc(d.desc||'')}</textarea>`:''}`;
// "Sobre o livro" na ficha: detalhes da cópia + descrição, fonte e quem cadastrou (lidos do catálogo quando a seção abre)
let about={};
const langName=c=>{if(!c)return'';try{return new Intl.DisplayNames([LG],{type:'language'}).of(c)||c}catch(e){return c}};
const srcName=s=>!s||!s.p||s.p==='manual'?tr('cadastro manual'):sourceLabel({p:s.p,kind:s.k||''});
// Quem grava direto no catálogo (sem aprovação): admin ou quem cadastrou o registro (o dono vem de loadAbout)
const catDirect=cid=>isAdmin||!!(user&&about[cid]&&about[cid]!=='l'&&about[cid].by===user.uid);
async function loadAbout(cid){about[cid]='l';let a={desc:'',src:null,byName:'',at:0,isbn:'',by:''};
  try{const g=await getDoc(doc(db,'catalog',cid));if(g.exists()){const c=g.data();a={desc:c.desc||'',src:c.src||null,byName:c.byName||'',at:c.at||0,isbn:c.isbn||'',by:c.by||''}}}catch(e){console.error(e)}
  about[cid]=a;const b=typeof sheet==='number'&&byId(sheet);if(b&&b.cid===cid)renderSheet();
  // Formulário de edição aberto: o aviso depende de quem cadastrou (troca só o texto, sem redesenhar os campos)
  const n=$('#catnote');if(n&&sheet==='edit'&&draft&&(byId(draft.editId)||{}).cid===cid)n.textContent=catNote(cid)}
// Aviso do formulário de edição de um livro ligado ao catálogo
const catNote=cid=>catDirect(cid)?tr('Os dados deste livro vêm do catálogo compartilhado. Sua alteração vale na hora para todos que têm este livro.'):tr('Os dados deste livro vêm do catálogo compartilhado. Sua alteração vale na hora para você e, depois de aprovada, para todos.');
function aboutHTML(b){const a=b.cid?about[b.cid]:null;if(b.cid&&a===undefined)loadAbout(b.cid);
  const kv=[[tr('Gêneros'),gnames(b.gen)],[tr('Subtítulo'),b.sub],[tr('Editora'),b.pub],[tr('Ano'),b.pyear||''],[tr('Edição'),b.ed],[tr('Idioma'),langName(b.lang)],['ISBN',b.isbn||(a&&a.isbn)]].filter(x=>x[1]);
  return(kv.length?kv.map(([k,v])=>`<div class="ba" style="margin-top:8px"><b style="color:var(--ink)">${k}</b> · ${esc(v)}</div>`).join(''):`<p class="ba" style="margin-top:6px">${tr('Sem detalhes. Toque em ✎ para completar.')}</p>`)
    +(a&&a!=='l'?`${a.desc?`<p style="font-size:13px;line-height:1.5;white-space:pre-line;margin:14px 0 0">${esc(a.desc)}</p>`:''}<p class="ba" style="margin-top:14px">${tr('Fonte: {s}',{s:esc(srcName(a.src))})}${a.byName&&a.at?' · '+tr('Cadastrado por {n} em {d}',{n:esc(a.byName),d:new Date(a.at).toLocaleDateString(LG)}):''}</p>`:b.cid?`<p class="ba">${tr('Carregando…')}</p>`:'')}
const thumb=u=>safeU(u)?`<img src="${safeU(u)}" alt="" referrerpolicy="no-referrer" style="width:44px;height:66px;object-fit:cover;border-radius:6px">`:`<span class="ba">${tr('sem capa')}</span>`;
function editsHTML(){if(!cedits.length)return'';
  return`<h3>${tr('Correções no catálogo')} · ${cedits.length}</h3>`+cedits.map(e=>`<div class="card" style="margin-bottom:10px"><div class="bt">${esc(e.title)}</div><div class="ba">${tr('sugerida por {n}',{n:esc(e.byName||'?')})}</div>${Object.keys(e.changes||{}).filter(k=>FLN[k]).map(k=>k==='cover'?`<div class="ba" style="margin-top:10px"><b>${tr('Capa')}</b></div><div style="display:flex;gap:10px;align-items:center;margin-top:4px">${thumb(e.old&&e.old.cover)}<span>→</span>${thumb(e.changes.cover)}</div>`:`<div class="ba" style="margin-top:10px"><b>${tr(FLN[k])}</b>: <s>${esc((k==='gen'?gnames((e.old||{})[k]):String((e.old||{})[k]??'')).slice(0,200))}</s> → ${esc((k==='gen'?gnames(e.changes[k]):String(e.changes[k]??'')).slice(0,400))}</div>`).join('')}<div class="two"><button class="btn soft" data-a="crej" data-v="${esc(e.id)}">${tr('Recusar')}</button><button class="btn" data-a="capp" data-v="${esc(e.id)}">${tr('Aprovar')}</button></div></div>`).join('')}
// Busca no catálogo: ISBN exato, ou título/autor por palavras
const catRes=d=>{const c=d.data();return{title:c.title,author:c.author,pages:c.pages,cover:safeU(c.cover),cid:d.id,v:c.v,isbn:c.isbn||'',sub:c.sub||'',pub:c.pub||'',publisher:c.pub||'',year:c.pyear||0,pyear:c.pyear||0,lang:c.lang||'',ed:c.ed||'',gen:cleanGenres(c.gen),...(c.bigSrc&&c.bigFp?{bigSrc:c.bigSrc,bigFp:c.bigFp}:{})}};
async function catSearch(q,isb){try{if(isb){const g=await catByIsbn(isb);return g?[catRes(g)]:[]}
  const n=nz(q);if(n.length<3)return[];const col=collection(db,'catalog'),toks=queryTokens(q),k=kwQueryToken(toks);
  // Começo do título (acha enquanto a primeira palavra ainda está sendo digitada) + qualquer palavra do título ou do autor (kw);
  // toda palavra digitada precisa bater.
  // Uma consulta que falhe não esconde o resultado da outra.
  const gs=(await Promise.allSettled([getDocs(query(col,where('t','>=',n),where('t','<=',n+''),limit(10))),k?getDocs(query(col,where('kw','array-contains',k),limit(30))):null])).map(r=>{if(r.status==='rejected'){console.error('[catálogo]',r.reason);return null}return r.value});
  const seen=new Set(),out=[];for(const g of gs)if(g)for(const d of g.docs)if(!seen.has(d.id)){seen.add(d.id);const r=catRes(d);if(matchesTokens(r,toks))out.push(r)}
  // Registro antigo sem ISBN do mesmo livro (título e autor) que outro com ISBN: fica só o com ISBN (ao ganhar ISBN, o livro muda de registro)
  const ta=r=>nz(r.title)+'|'+nz(r.author),withIsbn=new Set(out.filter(r=>r.isbn).map(ta));
  return out.filter(r=>r.isbn||!withIsbn.has(ta(r))).slice(0,10)}catch(e){console.error(e);return[]}}
async function cacheCover(url){try{const r=await fetch(url,{mode:'cors',referrerPolicy:'no-referrer'});if(!r.ok)return url;const b=await r.blob();
  return await new Promise(ok=>{const im=new Image();im.onload=()=>{if(im.width<60){ok(url);return}const w=200,h=Math.round(im.height*w/im.width),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);try{ok(c.toDataURL('image/jpeg',.7))}catch(e){ok(url)}};im.onerror=()=>ok(url);im.src=URL.createObjectURL(b)})}catch(e){return url}}
// Editora · ano · idioma · fonte (a fonte é a atribuição exigida, por exemplo, pelo Google Books)
const resMeta=r=>{const m=[r.publisher,r.year||'',(r.lang||'').toUpperCase()].filter(Boolean).map(esc).join(' · ');return m||r.src?`<div class="ba">${m}${m&&r.src?' · ':''}${r.src?`<span style="color:var(--g);font-weight:600">${esc(r.src)}</span>`:''}</div>`:''};
// Capas do Google ficam como link: não são copiadas para o banco
const GCOVER=/^https?:\/\/(books\.google\.[a-z.]+|[a-z0-9-]+\.googleusercontent\.com)\//;
const resList=l=>l===undefined?'':l===null?'<p class="ba">'+tr('Buscando…')+'</p>':l.length?l.map((r,i)=>`<button class="row" data-a="pick" data-i="${i}">${safeU(r.cover)?`<img src="${safeU(r.cover)}" alt="" referrerpolicy="no-referrer" data-t="${esc(r.title)}" class="th">`:'<span style="width:34px"></span>'}<div class="m"><div class="bt">${esc(r.title)}</div><div class="ba">${esc(r.author)}${r.pages?' · '+tr('{n} págs.',{n:r.pages}):''}${r.cid?' · '+tr('no catálogo Xilo'):''}</div>${resMeta(r)}</div></button>`).join(''):'<p class="ba">'+tr('Nada encontrado. Preencha manualmente.')+'</p>';
// "Buscar em outras fontes" aparece quando o catálogo achou algo (ver js/books/catalog.js)
const resHTML=l=>resList(l)+(draft&&draft.more&&l&&l.length?`<button class="lnk" style="margin-top:10px" data-a="more">${tr('Não é este? Buscar em outras fontes')}</button>`:'');
// Status no formulário de novo livro: nada vem marcado, para um livro já lido não entrar como Quero ler sem a pessoa perceber
const addStatus=d=>`<label id="lb-3">${tr('Status')}</label><div role="group" aria-labelledby="lb-3" class="seg">${[['want',tr('Quero ler')],['reading',tr('Lendo')],['read',tr('Lido')]].map(s=>`<button data-a="ds" data-v="${s[0]}" class="${d.status===s[0]?'on':''}" aria-pressed="${d.status===s[0]}">${s[1]}</button>`).join('')}</div>
    ${d.status==='read'?`<label id="lb-4">${tr('Quando terminou?')}</label><div role="group" aria-labelledby="lb-4" class="chips flat">${[CY,CY-1,CY-2,CY-3,CY-4,0].map(y=>{const on=(d.fy??CY)===y;return`<button type="button" class="chip ${on?'on':''}" data-a="dfy" data-v="${y}" aria-pressed="${on}">${y||tr('Não lembro')}</button>`}).join('')}</div>`:''}`;
const canAdd=d=>!!(d.status&&d.title.trim()&&+d.pages>0&&!d.busy);
// Fim do formulário de novo livro: listas, formatos e o botão de adicionar
const addTail=d=>`    <label id="lb-1">${tr('Listas')}</label><div role="group" aria-labelledby="lb-1" class="chips flat">${S.lists.map(L=>{const on=(d.lists||[]).includes(L.id);return`<button class="chip ${on?'on':''}" data-a="dl" data-v="${L.id}" aria-pressed="${on}">${L.priv?'🔒 ':''}${esc(L.name)}</button>`}).join('')}<button class="chip" data-a="lnew">+ ${tr('Nova lista')}</button></div>
    <label id="lb-2">${tr('Formatos que você tem')}</label><div role="group" aria-labelledby="lb-2" class="seg">${Object.keys(FM).map(k=>`<button data-a="df" data-v="${k}" class="${d.fmts.includes(k)?'on':''}">${FM[k][0]} ${FM[k][1]}</button>`).join('')}<button data-a="df" data-v="x" class="${d.fmts.length?'':'on'}">${tr('Não tenho')}</button></div>
    ${d.dups?dupHTML(d):`<button class="btn" data-a="add" ${canAdd(d)?'':'disabled'}${d.status?'':' aria-describedby="st-h"'}>${tr(d.busy?'Verificando…':'Adicionar à biblioteca')}</button>${d.status?'':`<p class="ba tc" id="st-h" style="margin:8px 0 0">${tr('Escolha o status para adicionar.')}</p>`}`}${d.cid&&d.full&&d.orig?`<button class="btn soft" data-a="dfix" ${d.title.trim()&&+d.pages>0?'':'disabled'}>${tr('Salvar correção sem adicionar')}</button>`:''}<button class="btn ghost" data-a="close2">${tr('Cancelar')}</button>`;
// Fontes externas (js/books): Open Library, BrasilAPI, Wikidata (só ISBN) e Google Books pela camada de provedores, com tempo limite, cache, limite de requisições e log.
// Google Books: cache só na memória e por 1 h, e a capa fica como link (termos de uso do Google).
// Para ver o log no console: xiloLog()
const xhttp=createHttp({storage:(()=>{try{return localStorage}catch(e){return null}})(),limits:{openlibrary:{max:30},brasilapi:{max:20},wikidata:{max:30},googlebooks:{max:20,ttl:36e5,store:false}}});
const books=createBookSearch({http:xhttp,lang:LG,providers:[...DEFAULT_PROVIDERS,createWikidataProvider({langs:[...new Set([LG,'pt','en','es'])]}),createGoogleBooksProvider({key:GBOOKS_KEY})]});window.xiloLog=xhttp.getLog;
const lookupExt=q=>books.external(q);
// Catálogo do Xilo primeiro; fontes externas só se o catálogo não achar nada ou se a pessoa pedir
const cfs=createCatalogFirstSearch({catalog:catSearch,external:lookupExt});
async function moreExt(){if(!draft||!draft.res)return;const q=draft.q,cur=draft.res;draft.more=false;const b=$('#res');if(b)b.innerHTML=resHTML(cur)+'<p class="ba">'+tr('Buscando…')+'</p>';
  const res=await cfs.more(q,cur);if(draft&&draft.q===q&&draft.res===cur){draft.res=res;const b2=$('#res');if(b2)b2.innerHTML=resHTML(res)}}
let qt;function search(q){draft.q=q;draft.more=false;clearTimeout(qt);const box=$('#res');
  if(q.trim().length<3||(/^[\d\s-]+$/.test(q)&&q.replace(/\D/g,'').length<10)){draft.res=undefined;box.innerHTML='';return}
  draft.res=null;box.innerHTML=resHTML(null);
  qt=setTimeout(async()=>{const{res,more}=await cfs.first(q);
    if(draft&&draft.q===q){draft.res=res;draft.more=more;const b=$('#res');if(b)b.innerHTML=resHTML(res)}},450)}
const CAM=!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);
let stream=null,scanOn=false,zx=null;
// Câmera traseira em alta resolução: sem width/height o navegador entrega 640×480, que esticado na tela fica borrado
const CAMC={audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}};
// Foco automático contínuo, onde o aparelho deixa (vários Android abrem a câmera da web com o foco travado)
function camFocus(v){try{const t=v.srcObject&&v.srcObject.getVideoTracks()[0],c=t&&t.getCapabilities&&t.getCapabilities();
  if(c&&c.focusMode&&c.focusMode.includes('continuous'))t.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{})}catch(e){}}
const isIsbnCode=c=>/^97[89]\d{10}$/.test(String(c||'').trim());
const loadZX=()=>window.ZXing?Promise.resolve():new Promise((ok,no)=>{const e=document.createElement('script');e.src='https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';e.onload=ok;e.onerror=no;document.head.appendChild(e)});
function stopScan(){const was=scanOn;scanOn=false;setTimeout(()=>{if(was)syncHist()});$('#scanner').hidden=true;if(stream){stream.getTracks().forEach(x=>x.stop());stream=null}if(zx){try{zx.reset()}catch(e){}zx=null}$('#scanner video').srcObject=null}
async function startScan(mode='isbn'){$('#scanner p').textContent=tr(mode==='qr'?'Aponte a câmera para o QR code do amigo.':'Aponte a câmera para o código de barras do livro.');
  // Enquadramento: retângulo largo para código de barras, quadrado para QR code
  const box=$('#scanner'),v=box.querySelector('video');box.classList.toggle('qr',mode==='qr');box.hidden=false;scanOn=true;syncHist();
  const done=c=>{if(!scanOn)return;if(mode==='qr'){let id=null;try{id=new URL(String(c)).searchParams.get('add')}catch(e){}if(id){stopScan();openInvite(id)}return}if(!isIsbnCode(c))return;const code=String(c).trim();stopScan();draft.q=code;render();search(code)};
  try{let det=null;try{if('BarcodeDetector' in window)det=new BarcodeDetector({formats:[mode==='qr'?'qr_code':'ean_13']})}catch(e){}
    if(det){stream=await navigator.mediaDevices.getUserMedia(CAMC);v.srcObject=stream;await v.play();camFocus(v);
      const loop=async()=>{if(!scanOn)return;try{const r=await det.detect(v);if(r[0])done(r[0].rawValue)}catch(e){}if(scanOn)setTimeout(loop,200)};loop()}
    else{await loadZX();zx=new ZXing.BrowserMultiFormatReader(new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS,[mode==='qr'?ZXing.BarcodeFormat.QR_CODE:ZXing.BarcodeFormat.EAN_13]]]));
      await zx.decodeFromConstraints(CAMC,v,r=>{if(r)done(r.getText())});camFocus(v)}
  }catch(e){stopScan();msg(tr(e&&e.name==='NotAllowedError'?'Permita o acesso à câmera para escanear.':'Não foi possível abrir a câmera.'))}}
$('#scanner p').textContent=tr('Aponte a câmera para o código de barras do livro.');$('#scanner .btn').textContent=tr('Cancelar');
const byId=id=>S.books.find(b=>b.id==id);
// IDs únicos entre aparelhos: milissegundos × 1000 + aleatório (inteiro seguro, cresce com o tempo)
const newId=()=>{let id;do id=Date.now()*1000+Math.floor(Math.random()*1000);while(byId(id));return id};
// Correção para trás: desconta as páginas das sessões mais recentes deste livro
function undo(bid,n){const l=S.sessions.filter(x=>x.b===bid).sort((x,y)=>x.d<y.d?1:x.d>y.d?-1:x.id<y.id?1:-1);
  for(const x of l){if(n<=0)break;const k=Math.min(x.p,n);x.p-=k;n-=k}S.sessions=S.sessions.filter(x=>x.p>0)}
// Histórico de leituras: reads=[{s:início,f:fim ('AAAA-MM-DD' ou só 'AAAA' em dados antigos),x:data em que abandonou}]
const today=()=>dk(new Date()),ry=r=>r.f?+r.f.slice(0,4):0,isRe=b=>b.reads.some(r=>r.f);
const fd=d=>d&&d.length===10?new Date(d+'T00:00:00').toLocaleDateString(LG,{day:'numeric',month:'short',year:'numeric'}):d||'';
const norm=b=>{if(!Array.isArray(b.reads))b.reads=b.status==='read'&&b.year?[{s:'',f:String(b.year)}]:b.status==='reading'?[{s:'',f:''}]:b.status==='dropped'?[{s:'',f:'',x:String(b.year||CY)}]:[];
  b.rating=b.rating||0;b.prev=b.prev||0;b.fav=!!b.fav;return b};
// Vezes lido = leituras terminadas no histórico + leituras anteriores ao app (b.prev)
const timesRead=b=>b.reads.filter(r=>r.f).length+(b.prev||0);
const openRead=b=>{const r=b.reads[b.reads.length-1];return r&&!r.f?r:null};
function finish(b,ap){let r=openRead(b);if(!r)b.reads.push(r={s:'',f:''});r.f=today();delete r.x;if(ap)r.ap=ap;b.status='read';b.page=b.pages;b.year=CY}
// Marcar como Lido no meio do livro: o que faltava vira sessão de hoje (r.ap). Da página 0, sem nada registrado, não: pode ser
// uma leitura antiga (r.z = voltar para Lendo no mesmo dia recomeça do 0). log: "Terminei o livro" do + pág., que sempre registra.
function setStatus(b,v,log){const prev=b.status;if(prev===v)return;
  if(v==='read'){let ap=0;const z=!b.page&&!log;if(prev==='reading'&&b.pages>b.page&&!z){ap=b.pages-b.page;S.sessions.push({id:sid(),d:today(),p:ap,b:b.id})}finish(b,ap);if(z)b.reads[b.reads.length-1].z=1}
  else if(v==='reading'){const l=b.reads[b.reads.length-1];
    if(prev==='read'){if(l&&l.f===today()){l.f='';if(l.ap){undo(b.id,l.ap);b.page-=l.ap}else if(l.z)b.page=0;delete l.ap;delete l.z}else{b.reads.push({s:today(),f:''});b.page=0}}
    else{const r=openRead(b);if(r)delete r.x;else b.reads.push({s:today(),f:''})}
    b.status='reading';b.year=0}
  else if(v==='want'){if(openRead(b))b.reads.pop();b.status='want';b.page=0;b.year=0}
  else if(v==='dropped'){let r=openRead(b);if(!r)b.reads.push(r={s:'',f:''});r.x=today();b.status='dropped';b.year=CY}}
// Previsão: ritmo deste livro nos últimos 21 dias
function eta(b){const rem=b.pages-b.page;if(rem<=0)return'';const lim=new Date();lim.setDate(lim.getDate()-20);const L=dk(lim),T=today();
  const ss=S.sessions.filter(x=>x.b===b.id&&x.d>=L&&x.d<=T);if(!ss.length)return'';const first=ss.reduce((m,x)=>x.d<m?x.d:m,T);
  const span=Math.max(3,Math.round((new Date(T+'T00:00:00')-new Date(first+'T00:00:00'))/864e5)+1),n=Math.ceil(rem/(ss.reduce((t,x)=>t+x.p,0)/span));
  return n<=1?tr('≈ 1 dia no seu ritmo'):tr('≈ {n} dias no seu ritmo',{n})}
const stars=n=>n?`<span class="str">★ ${n}</span>`:'';
const fmtN=n=>n.toLocaleString(LG);
const sid=()=>'s'+Date.now()+Math.random().toString(36).slice(2,6);
const ph=t=>{let h=0;for(const c of t)h=(h*31+c.charCodeAt(0))%360;return{bg:`linear-gradient(150deg,hsl(${h} 45% 38%),hsl(${(h+50)%360} 50% 24%))`,ch:(t[0]||'?').toUpperCase()}};
// Marca-página na capa: amarelo (o do logo) para quem está lendo, verde para os lidos
const RIBG=RIB.replace('#e9a93a','#2f9e6a').replace('#f7d27a','#9fe0bf');
// Fita do status na capa: azul = quero ler, amarela = lendo, verde = lido (abandonado fica sem)
const RIBB=RIB.replace('#e9a93a','#3f7fd6').replace('#f7d27a','#9cc3f5');
const rib=b=>{const r={want:RIBB,reading:RIB,read:RIBG}[b.status];return r?`<svg class="rib" viewBox="176 0 160 440" aria-hidden="true">${r}</svg>`:''};
function cover(b,bd=''){bd=rib(b)+bd;const cu=safeU(b.cover);if(cu)return`<div class="cv"><img src="${cu}" alt="" referrerpolicy="no-referrer" data-t="${esc(b.title)}">${bd}</div>`;
  const p=ph(b.title);return`<div class="cv" style="background:${p.bg}">${esc(p.ch)}${bd}</div>`}
const badges=b=>(b.status==='reading'?`<span class="bdg">${pct(b)}%</span>`:b.status==='read'?`<span class="bdg">✓ ${tr('Lido')}</span>`:b.status==='dropped'?`<span class="bdg">${tr('Abandonado')}</span>`:'')+(b.lent?`<span class="bdg lo">${tr('Emprestado')}</span>`:'');
document.addEventListener('error',e=>{const i=e.target;if(!i||i.tagName!=='IMG'||!i.dataset.t)return;const p=i.parentElement;if(p.classList.contains('cv')){const q=ph(i.dataset.t);p.style.background=q.bg;p.textContent=q.ch}else i.style.visibility='hidden'},true);
const fmts=b=>`<div class="fm">${Object.keys(FM).map(k=>`<i class="${b.fmts.includes(k)?'y':''}" title="${FM[k][1]}">${FM[k][0]}</i>`).join(' ')}</div>`;
const pct=b=>b.pages?Math.round(100*b.page/b.pages):0;
function weekSums(off){const m=monday(NOW);m.setDate(m.getDate()-7*off);const a=[0,0,0,0,0,0,0];
  S.sessions.forEach(s=>{const i=Math.round((new Date(s.d+'T00:00:00')-m)/864e5);if(i>=0&&i<7)a[i]+=s.p});return a}
// ---------- Microinterações ----------
const RM=matchMedia('(prefers-reduced-motion: reduce)');
const buzz=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};
// Anel da semana: anima do último valor visto até o atual (fica parado enquanto uma ficha está aberta)
let ringShown=null,ringAnim=null,popUI=null;
function animateRing(){const a=ringAnim;ringAnim=null;const c=$('#rg'),t=$('#rgn');if(!a||!c||!t)return;
  if(RM.matches){c.style.strokeDashoffset=a.to.off;t.textContent=a.to.tot;return}
  c.style.transition='stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)';requestAnimationFrame(()=>requestAnimationFrame(()=>{c.style.strokeDashoffset=a.to.off}));
  const t0=performance.now(),f=a.from.tot,d=a.to.tot-f;const step=now=>{const k=Math.min(1,(now-t0)/900),e=1-Math.pow(1-k,3);t.textContent=Math.round(f+d*e);if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
function confetti(){if(RM.matches)return;const c=document.createElement('canvas'),r=devicePixelRatio||1,W=innerWidth,H=innerHeight;
  c.width=W*r;c.height=H*r;c.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';document.body.appendChild(c);
  const x=c.getContext('2d');x.scale(r,r);const col=['#1e6a4b','#4fbf8b','#e0a526','#d64545','#3b82f6','#a855f7'];
  const P=Array.from({length:110},()=>({x:W/2,y:H*.35,vx:(Math.random()-.5)*12,vy:-Math.random()*11-4,s:5+Math.random()*5,a:Math.random()*6,va:(Math.random()-.5)*.4,c:col[Math.random()*col.length|0]}));
  const t0=performance.now();const f=now=>{const k=(now-t0)/1800;x.clearRect(0,0,W,H);
    for(const p of P){p.vy+=.35;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.a+=p.va;x.save();x.globalAlpha=Math.max(0,1-k);x.translate(p.x,p.y);x.rotate(p.a);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);x.restore()}
    if(k<1)requestAnimationFrame(f);else c.remove()};requestAnimationFrame(f)}
const weekTot=()=>weekSums(0).reduce((a,b)=>a+b,0);
// Compara antes/depois de registrar: livro terminado, meta do ano ou da semana batida
const snapGoals=b=>({w:weekTot(),y:readIn(CY).length,reading:b.status==='reading'});
function celebrate(b,s0){const yg=S.yg[CY]||0,y1=readIn(CY).length,w1=weekTot(),fin=s0.reading&&b.status==='read';
  const t=fin&&yg&&s0.y<yg&&y1>=yg?tr('Meta do ano batida!'):fin?tr('Livro terminado!'):s0.w<S.goal&&w1>=S.goal?tr('Meta da semana batida!'):'';
  if(t){msg(t,1);buzz([30,40,30]);confetti()}}
// Início: saudação, cartão da semana (anel, hoje, sequência, dias), lendo agora (com + pág.) e semanas anteriores
const kNum=n=>n<1000?String(n):(Math.round(n/100)/10).toLocaleString(LG)+'k';
const hello=()=>{const h=new Date().getHours(),g=tr(h<5?'Boa noite':h<12?'Bom dia':h<18?'Boa tarde':'Boa noite'),n=(meName()||'').trim().split(/\s+/)[0];return n?tr('{g}, {n}',{g,n}):g};
const RD_MAX=3;
function readingRow(b){const P=b.pages,p=pct(b);
  return`<div class="rr"><button class="rr-o" data-a="open" data-id="${b.id}">${cover(b)}<div class="m"><div class="bt">${esc(b.title)}</div><div class="ba">${P?tr('Página {a} de {b}',{a:b.page,b:P})+' · '+p+'%':tr('Página {a}',{a:b.page})}</div>${P?`<div class="pb"><i style="width:${p}%"></i></div>`:''}</div></button><button class="qb" data-a="qlog" data-id="${b.id}" aria-label="${tr('Registrar leitura de {t}',{t:esc(b.title)})}">+ ${tr('pág.')}</button></div>`}
function viewWeek(){
  const w=weekSums(0),tot=w.reduce((a,b)=>a+b,0),g=S.goal,C=2*Math.PI*52,rem=g-tot,td=(NOW.getDay()+6)%7;
  const past=[5,4,3,2,1,0].map(o=>weekSums(o).reduce((a,b)=>a+b,0)),pm=Math.max(g,...past);
  const rd=S.books.filter(b=>b.status==='reading'),want=S.books.some(b=>b.status==='want');
  const to={off:C*(1-Math.min(1,tot/g)),tot},from=ringShown||{off:C,tot:0},rs=sheet?(ringShown||to):from;
  if(!sheet){ringAnim=from.off!==to.off||from.tot!==to.tot?{from,to}:null;ringShown=to}
  // Meta de hoje: o que falta na semana dividido pelos dias que restam (hoje incluído)
  const before=w.slice(0,td).reduce((a,b)=>a+b,0),left=g-before,dT=left>0?Math.ceil(left/(7-td)):0,tdy=w[td],st=streakNow();
  const msgTop=!S.sessions.length?tr('Registre a leitura de hoje e acompanhe a semana aqui.'):rem>0?tr('Faltam {n} páginas até domingo.',{n:rem}):tr('Meta da semana batida!');
  const extra=S.sessions.length&&rem<0?`<p class="wk-x">${tr('{n} páginas além da meta',{n:fmtN(-rem)})}</p>`:'';
  const mon=monday(NOW),wkL=o=>{if(!o)return tr('Esta');const d=new Date(mon);d.setDate(d.getDate()-7*o);return d.toLocaleDateString(LG,{day:'numeric',month:'numeric'})};
  const dayN=i=>new Date(2024,0,1+i).toLocaleDateString(LG,{weekday:'long'});
  return`<div class="hi-top"><div><p>${esc(hello())}</p><h1>${tr('Sua semana de leitura')}</h1></div><button class="hi-av" data-a="tab" data-v="friends" aria-label="${tr('Seu perfil')}">${av(me&&me.photo,meName(),42)}</button></div>
  <section class="wk" aria-labelledby="wk-h">
  <div class="wk-top"><svg width="124" height="124" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="9"/><circle cx="60" cy="60" r="52" fill="none" stroke="#f2c14e" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C}" id="rg" style="stroke-dashoffset:${rs.off}" transform="rotate(-90 60 60)"/><text id="rgn" x="60" y="62" text-anchor="middle" font-family="Literata,Georgia,serif" font-weight="700" font-size="30" fill="currentColor">${rs.tot}</text><text x="60" y="80" text-anchor="middle" font-size="10" fill="#d4ebe0">${tr('de {g} páginas',{g})}</text></svg>
  <div class="wk-tx"><h2 id="wk-h">${tr('Esta semana')}</h2><p class="wk-msg">${msgTop}</p>${extra}<button class="wk-goal" data-a="goalopen" aria-label="${tr('Mudar a meta da semana: {g} páginas',{g})}">${tr('Meta')} ${g} ✎</button></div></div>
  <div class="wk-tiles"><div><small>${tr('Hoje')}</small><b>${dT?(tdy>=dT?'✓ ':'')+tr('{a} de {b} pág.',{a:tdy,b:dT}):tr('{n} pág.',{n:tdy})}</b></div><div><small>${tr('Sequência')}</small><b>${st?nDays(st):tr('Comece hoje')}</b></div></div>
  <ol class="wk-days" aria-label="${tr('Páginas por dia')}">${w.map((v,i)=>`<li class="${v?'on':i<=td?'z':''} ${i===td?'td':''}" aria-label="${esc(dayN(i))}: ${tr('{n} pág.',{n:v})}"><i aria-hidden="true">${v?kNum(v):i<=td?'0':''}</i><span aria-hidden="true">${WD[i]}</span></li>`).join('')}</ol>
  </section>
  <h3 class="stl">${tr('Lendo agora')}</h3>${rd.length?`<div class="rlist">${rd.slice(0,RD_MAX).map(readingRow).join('')}${rd.length>RD_MAX?`<button class="rmore" data-a="golib" data-v="reading">${tr('Ver todos ({n})',{n:rd.length})}</button>`:''}</div>`
    :`<div class="rlist rempty"><p>${tr('Nenhum livro em leitura agora.')}</p>${want?`<button class="btn" data-a="golib" data-v="want">${tr('Escolher do Quero ler')}</button>`:`<p class="ba">${tr('Nenhum livro em leitura. Abra um na biblioteca e toque em Lendo.')}</p>`}</div>`}
  <h3 class="stl">${tr('Semanas anteriores')}</h3><div class="bars">${past.map((v,i)=>`<div class="${i===5?'hi':''}">${v}<span style="height:${Math.round(v/pm*62)}px"></span><em>${wkL(5-i)}</em></div>`).join('')}</div>
`}
// Janela do + pág.: estou na página N (− / + / atalhos), hoje ou ontem; Terminei o livro marca como lido
let qlogId=null;
function qdText(b,n){const P=b.pages,d=n-b.page;if(!d)return tr('Sem mudança');if(d<0)return tr('{n} páginas (corrige o registro)',{n:d});
  return tr(logDay?'+{n} páginas ontem':'+{n} páginas hoje',{n:d})+(P?' · '+(n>=P?tr('termina o livro'):tr('faltam {n}',{n:P-n})):'')}
const clampPg=(b,n)=>Math.max(0,b.pages?Math.min(b.pages,n):n);
function qlogSheet(){const b=byId(qlogId);if(!b)return'';const P=b.pages,cur=clampPg(b,Math.round(+(pgDraft??b.page))||0);
  return`<div class="sh" data-a="close"><div><div class="qhd">${cover(b)}<div><h2>${esc(b.title)}</h2><p class="ba">${P?tr('Você parou na página {a} de {b}',{a:b.page,b:P}):tr('Você parou na página {a}',{a:b.page})}${eta(b)?' · '+eta(b):''}</p></div></div>
  <label for="pg" class="tc">${tr('Estou na página')}</label><div class="qstep"><button data-a="qadd" data-v="-1" aria-label="${tr('Uma página a menos')}">−</button><input id="pg" type="number" min="0"${P?` max="${P}"`:''} inputmode="numeric" value="${cur}" aria-describedby="qd"><button data-a="qadd" data-v="1" aria-label="${tr('Uma página a mais')}">+</button></div>
  <p id="qd" class="qd" aria-live="polite">${qdText(b,cur)}</p>
  <div class="qadd" role="group" aria-label="${tr('Somar páginas')}">${[5,10,20,50].map(n=>`<button data-a="qadd" data-v="${n}">+${n}</button>`).join('')}</div>
  <div role="group" aria-label="${tr('Quando')}" class="seg">${[0,1].map(i=>`<button class="${logDay===i?'on':''}" data-a="lday" data-v="${i}" aria-pressed="${logDay===i}">${tr(i?'Ontem':'Hoje')}</button>`).join('')}</div>
  <button class="btn" style="margin-top:16px" data-a="qsave">${tr('Salvar')}</button>${P?`<button class="lnk tc" style="display:block;margin:10px auto 0" data-a="qfin">${tr('Terminei o livro')}</button>`:''}</div></div>`}
function goalSheet(){return`<div class="sh" data-a="close"><div><h2>${tr('Meta da semana')}</h2><label for="gl">${tr('Meta semanal de páginas')}</label><input id="gl" type="number" min="10" step="10" inputmode="numeric" value="${S.goal}" data-a="goal">
  <div class="chips" style="margin:12px 0 0">${[100,200,350,500,700].map(n=>`<button class="chip ${S.goal===n?'on':''}" data-a="goalset" data-v="${n}" aria-pressed="${S.goal===n}">${n}</button>`).join('')}</div>
  <p class="ba">${tr('A meta de hoje é o que falta na semana dividido pelos dias que restam.')}</p><button class="btn" data-a="close2">${tr('Pronto')}</button></div></div>`}
// Registrar leitura: a pessoa diz em que página está; a diferença vira uma sessão (hoje ou ontem) ou desconta das sessões
function logPage(b,n){const s0=snapGoals(b);n=clampPg(b,n);const d=n-b.page;if(d>0)S.sessions.push({id:sid(),d:logDay?(x=>(x.setDate(x.getDate()-1),dk(x)))(new Date()):today(),p:d,b:b.id});else if(d<0)undo(b.id,-d);b.page=n;if(b.pages&&n>=b.pages)finish(b);logDay=0;pgDraft=null;buzz(15);celebrate(b,s0)}
// Busca da Biblioteca também procura no catálogo Xilo: livros que ainda não tenho, para adicionar com um toque
// Busca no catálogo enquanto a pessoa digita (Biblioteca e "Adicionar à lista"): st guarda { q, res } e o timer;
// res undefined = sem busca, null = buscando. Só redesenha (draw) se a busca ainda é a mesma quando a resposta chega.
function catTyped(st,raw,draw){const q=raw.trim();clearTimeout(st.t);if(nz(q).length<3){st.q='';st.res=undefined;return}if(st.q===q)return;st.q=q;st.res=null;
  st.t=setTimeout(async()=>{const isb=/^[\d\s-]+$/.test(q)?validIsbn13(q):'';const res=await catSearch(isb?'':q,isb);if(st.q===q){st.res=res;draw()}},400)}
const lcat={q:'',res:undefined};
function libCatSearch(){catTyped(lcat,libQ,()=>{const g=$('#lg');if(g)g.innerHTML=libGrid()})}
// Registro sem ISBN conta como meu se eu tenho um livro com o mesmo título e autor (por exemplo, depois de pôr o ISBN no meu)
const ownsCat=r=>S.books.some(b=>(r.cid&&b.cid===r.cid)||(r.isbn&&validIsbn13(b.isbn)===r.isbn)||(!r.isbn&&nz(b.title)===nz(r.title)&&nz(b.author)===nz(r.author)));
const libCatHTML=()=>catBlock(lcat,'lcat','lext');
// Resultados do catálogo Xilo (livros que ainda não tenho); ia = ação ao tocar num resultado, ea = buscar em outras fontes
// (sem ea, só aponta para a Biblioteca: livro novo se cadastra sempre por lá)
function catBlock(st,ia,ea){if(st.res===undefined||!st.q)return'';const L=(st.res||[]).map((r,i)=>[r,i]).filter(([r])=>!ownsCat(r));
  return`<div style="font-size:12px;font-weight:700;color:var(--mute);margin:20px 0 8px">${tr('No catálogo Xilo')}</div>`+(st.res===null?`<p class="ba">${tr('Buscando…')}</p>`:L.length?L.map(([r,i])=>`<button class="row" data-a="${ia}" data-i="${i}">${safeU(r.cover)?`<img src="${safeU(r.cover)}" alt="" referrerpolicy="no-referrer" data-t="${esc(r.title)}" class="th">`:'<span style="width:34px"></span>'}<div class="m"><div class="bt">${esc(r.title)}</div><div class="ba">${esc(r.author)}${r.pages?' · '+tr('{n} págs.',{n:r.pages}):''}</div>${resMeta(r)}</div>${r.cid?`<span role="button" tabindex="0" class="hrt" style="color:var(--mute);margin-right:6px" data-a="cshare" data-v="${ia}" data-i="${i}" aria-label="${tr('Compartilhar livro')}">${SHARE_I}</span>`:''}<span style="font-size:22px;color:var(--g);font-weight:600" aria-hidden="true">+</span></button>`).join(''):`<p class="ba">${tr('Nada no catálogo Xilo com essa busca.')}</p>`)
    +(ea?`<button class="lnk" style="margin-top:6px" data-a="${ea}">${tr('Buscar em outras fontes ou cadastrar')}</button>`:`<p class="ba" style="margin-top:8px">${tr('Não achou? Cadastre o livro pela aba Biblioteca.')}</p>`)}
// Busca do catálogo dentro de "Adicionar à lista"
const lpcat={q:'',res:undefined};
function lpCatSearch(){catTyped(lpcat,lpq,()=>{const r=$('#lpr');if(r)r.innerHTML=lpRows()})}
// Biblioteca: busca, status (pílulas com contagem), filtros da janela (autor, formato, emprestados) e ordem.
// lf vale até fechar o app; o status e a ordem ficam no aparelho.
const LST=[['','Todos'],['reading','Lendo'],['want','Quero ler'],['read','Lidos'],['dropped','Abandonados']];
const lfOk=b=>(!lf.fm.length||lf.fm.some(f=>f==='x'?!b.fmts.length:b.fmts.includes(f)))&&(!lf.au.length||lf.au.includes(b.author))&&(!lf.lent||b.lent);
const lfCount=()=>lf.fm.length+lf.au.length+(lf.lent?1:0);
const libBase=()=>{const q=nz(libQ);return S.books.filter(b=>lfOk(b)&&(!q||nz(b.title+' '+b.author).includes(q)))};
const bySort={title:(a,b)=>a.title.localeCompare(b.title,LG,{sensitivity:'base'}),author:(a,b)=>a.author.localeCompare(b.author,LG,{sensitivity:'base'})||a.title.localeCompare(b.title,LG,{sensitivity:'base'}),rating:(a,b)=>(b.rating||0)-(a.rating||0)||a.title.localeCompare(b.title,LG,{sensitivity:'base'})};
function libList(){const L=libBase().filter(b=>!libSt||b.status===libSt);return bySort[libSort]?L.sort(bySort[libSort]):L}
function libGrid(){const q=nz(libQ),L=libList(),any=q||lfCount()||libSt;
  return L.length?`<div class="grid">${L.map(b=>`<button class="bk" data-a="open" data-id="${b.id}">${cover(b,badges(b))}<div class="bt">${b.fav?'<span style="color:#d64545">♥</span> ':''}${esc(b.title)}</div><div class="ba">${esc(b.author)}</div>${fmts(b)}</button>`).join('')}</div>`
    +libCatHTML():(q&&lcat.q?'':'<p class="empty">'+tr(any?'Nenhum livro encontrado.':'Nenhum livro aqui ainda. Toque em + para adicionar.')+'</p>'+(any||S.books.length?'':`<p class="tc"><button class="lnk" data-a="impopen">${tr('Vem do Goodreads? Importe sua biblioteca')}</button></p>`))+libCatHTML()}
// Pílulas de status (só os que têm livros, mais o escolhido) e os filtros ligados, cada um com um × para tirar
function libStatusHTML(){const B=libBase(),n=k=>k?B.filter(b=>b.status===k).length:B.length;
  const pills=LST.filter(([k])=>!k||k===libSt||n(k)).map(([k,l])=>`<button class="spill ${libSt===k?'on':''}" data-a="libst" data-v="${k}" aria-pressed="${libSt===k}">${tr(l)} <span>${n(k)}</span></button>`).join('');
  const x=(k,v,l)=>`<button class="fx" data-a="lfx" data-k="${k}" data-v="${esc(v)}" aria-label="${tr('Tirar filtro {x}',{x:esc(l)})}">${esc(l)} ${X_I}</button>`;
  const on=[...lf.au.map(a=>x('au',a,a)),...lf.fm.map(f=>x('fm',f,f==='x'?tr('Não tenho'):FM[f][1])),...(lf.lent?[x('lent','1',tr('Emprestados'))]:[])].join('');
  return`<div class="pills" role="group" aria-label="${tr('Status')}">${pills}</div>${on?`<div class="fxs">${on}</div>`:''}`}
const FILT_I='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  X_I='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
function viewLib(){const k=lfCount();
  return`<div class="lhead"><h1>${tr('Biblioteca')}</h1><span class="ba">${S.books.length===1?tr('1 livro'):tr('{n} livros',{n:S.books.length})}</span></div>
  <div class="srow"><input type="search" data-a="ls" placeholder="${tr('Buscar na biblioteca')}" aria-label="${tr('Buscar na biblioteca')}" value="${esc(libQ)}" autocomplete="off"><button class="fbtn" data-a="lfilt" aria-label="${tr('Filtros e ordem')}${k?' · '+tr('{n} ligados',{n:k}):''}">${FILT_I}${k?`<span class="nb">${k}</span>`:''}</button></div>
  <div id="lst">${libStatusHTML()}</div>
  <div id="lg">${libGrid()}</div>
  <button class="fab" data-a="new" aria-label="${tr('Adicionar livro')}">+</button>`}
// Janela de filtros: ordem, autor (os mais frequentes primeiro, com busca), formato e só os emprestados
function authorRows(){const c=new Map();for(const b of S.books)if(b.author)c.set(b.author,(c.get(b.author)||0)+1);
  const q=nz(lauQ),L=[...c].filter(([a])=>lf.au.includes(a)||!q||nz(a).includes(q)).sort((x,y)=>(lf.au.includes(y[0])-lf.au.includes(x[0]))||y[1]-x[1]||x[0].localeCompare(y[0],LG)).slice(0,q?30:8);
  return L.length?L.map(([a,n])=>`<label class="arow"><input type="checkbox" data-a="lfau" data-v="${esc(a)}"${lf.au.includes(a)?' checked':''}><span>${esc(a)}</span><span class="ba">${n}</span></label>`).join(''):`<p class="ba">${tr('Ninguém encontrado.')}</p>`}
function lfiltSheet(){const n=libList().length;
  return`<div class="sh" data-a="close"><div><div class="hrow" style="justify-content:space-between;align-items:center"><h2 class="m0">${tr('Filtros')}</h2><button class="lnk" style="margin:0;font-size:14px" data-a="lfclear">${tr('Limpar')}</button></div>
  <label id="lb-ord">${tr('Ordenar por')}</label><div class="vt wide" role="group" aria-labelledby="lb-ord">${[['recent','Recentes'],['title','Título'],['author','Autor'],['rating','Nota']].map(([k,l])=>`<button data-a="lsortby" data-v="${k}" aria-pressed="${libSort===k}">${tr(l)}</button>`).join('')}</div>
  <label for="in-lau">${tr('Autor')}</label><input id="in-lau" type="search" data-a="lauq" placeholder="${tr('Buscar autor')}" value="${esc(lauQ)}" autocomplete="off"><div id="lau">${authorRows()}</div>
  <label id="lb-fmt">${tr('Formato')}</label><div class="chips flat" role="group" aria-labelledby="lb-fmt">${[...Object.keys(FM).map(k=>[k,FM[k][1]]),['x',tr('Não tenho')]].map(([k,l])=>`<button class="chip ${lf.fm.includes(k)?'on':''}" data-a="lffm" data-v="${k}" aria-pressed="${lf.fm.includes(k)}">${l}</button>`).join('')}</div>
  <label class="arow tgl"><span>${tr('Só os emprestados')}</span><input type="checkbox" data-a="lflent"${lf.lent?' checked':''}></label>
  <button class="btn" data-a="close2">${n===1?tr('Ver 1 livro'):tr('Ver {n} livros',{n})}</button></div></div>`}
function yearCard(read,year){
  const pre=year+'-',ss=S.sessions.filter(x=>x.d.startsWith(pre)),pages=ss.reduce((t,x)=>t+x.p,0),g=S.yg[year]||0,n=read.length;
  const wk={};ss.forEach(x=>{const k=dk(monday(new Date(x.d+'T00:00:00')));wk[k]=(wk[k]||0)+x.p});const best=Math.max(0,...Object.values(wk));
  const rt=read.filter(b=>b.rating),avg=rt.length?(rt.reduce((t,b)=>t+b.rating,0)/rt.length).toFixed(1):'–';
  const ac={};read.forEach(b=>{if(![tr('Autor desconhecido'),'Autor desconhecido','Unknown author'].includes(b.author))ac[b.author]=(ac[b.author]||0)+1});
  const ta=Object.entries(ac).sort((x,y)=>y[1]-x[1])[0],top=[...rt].sort((x,y)=>y.rating-x.rating||y.fav-x.fav)[0];
  return`<div class="card"><div style="font-size:12px;font-weight:700;color:var(--mute);margin-bottom:4px">${tr('Retrospectiva {y}',{y:year})}</div>
  <div><span class="num">${n}</span> <b>${g?(g===1?tr('de 1 livro'):tr('de {g} livros',{g})):n===1?tr('livro lido'):tr('livros lidos')}</b></div>
  ${g?`<div class="pb" style="height:8px"><i style="width:${Math.min(100,Math.round(100*n/g))}%"></i></div>${n>=g?`<p class="hl"><b>${tr('Meta do ano batida!')}</b></p>`:''}`:''}
  <div class="goal">${tr('Meta de livros')} <input type="number" min="0" inputmode="numeric" value="${g||''}" placeholder="–" data-a="ygoal" data-y="${year}" aria-label="${tr('Meta de livros')} ${year}"> ${tr('livros')}</div>
  <div class="stg"><div><b>${fmtN(pages)}</b><span>${tr('Páginas lidas')}</span></div><div><b>${fmtN(best)}</b><span>${tr('Melhor semana')}</span></div><div><b>${avg}</b><span>${tr('Nota média')}</span></div></div>
  ${ta&&ta[1]>1?`<p class="hl">${tr('Autor mais lido')}: <b>${esc(ta[0])}</b> · ${tr('{n} livros',{n:ta[1]})}</p>`:''}
  ${top?`<p class="hl">${tr('Melhor avaliado')}: <b>${esc(top.title)}</b> <span class="str">★ ${top.rating}</span></p>`:''}</div>`}
// Ano em que pretendo ler um livro da lista "Quero ler": 0 = sem ano definido; um ano que já passou conta no ano corrente
// Anos nos filtros: por padrão só o anterior, o atual e o próximo (mais o escolhido); o resto em "Mais anos"
let yAll=false;
const yChips=(ys,sel,act)=>{const near=y=>Math.abs(y-CY)<=1||y===sel,hid=ys.some(y=>!near(y));return(yAll?ys:ys.filter(near)).map(y=>`<button class="chip ${y===sel?'on':''}" data-a="${act}" data-v="${y}">${y}</button>`).join('')+(hid?`<button class="chip" data-a="yall">${tr(yAll?'Menos anos':'Mais anos')}</button>`:'')};
const planY=b=>+b.plan?Math.max(+b.plan,CY):0;
const yearsList=()=>[...new Set([CY-1,CY,CY+1,...S.books.filter(b=>b.status==='want').map(planY).filter(Boolean),...S.books.flatMap(b=>b.reads.map(ry)).filter(Boolean),...S.books.filter(b=>b.status==='dropped').map(b=>b.year),...S.sessions.map(x=>+x.d.slice(0,4))])].sort();
const readIn=y=>S.books.filter(b=>b.reads.some(r=>ry(r)===y));
const daySet=pre=>new Set(S.sessions.filter(x=>x.p>0&&(!pre||x.d.startsWith(pre))).map(x=>x.d));
function streakNow(){const set=daySet(),d=new Date();d.setHours(0,0,0,0);if(!set.has(dk(d)))d.setDate(d.getDate()-1);let n=0;while(set.has(dk(d))){n++;d.setDate(d.getDate()-1)}return n}
function streakMax(pre){let best=0,cur=0,prev=null;for(const d of [...daySet(pre)].sort()){const t=new Date(d+'T00:00:00');cur=prev&&Math.round((t-prev)/864e5)===1?cur+1:1;best=Math.max(best,cur);prev=t}return best}
const cmp=n=>new Intl.NumberFormat(LG,{notation:'compact',maximumFractionDigits:1}).format(n);
const nDays=n=>n===1?tr('1 dia seguido'):tr('{n} dias seguidos',{n});
// Calendário (estilo GitHub): colunas = semanas (seg–dom), cor pela fração da meta diária
function heatmap(y){const m={};S.sessions.forEach(x=>{if(x.d.startsWith(y+'-'))m[x.d]=(m[x.d]||0)+x.p});
  const st=monday(new Date(y,0,1)),T=today(),dg=Math.max(1,S.goal/7),C=12;let cells='',mon='',last=0;
  for(let i=0;;i++){const d=new Date(y,0,1+i);if(d.getFullYear()!==y)break;const k=dk(d),v=m[k]||0,col=Math.floor(Math.round((d-st)/864e5)/7),row=(d.getDay()+6)%7;last=col;
    if(d.getDate()===1)mon+=`<text x="${col*C}" y="9" font-size="9" fill="var(--mute)">${d.toLocaleDateString(LG,{month:'short'}).replace('.','')}</text>`;
    const op=v?(v>=dg*1.5?1:v>=dg?.8:v>=dg/2?.55:.32):0;
    cells+=`<rect x="${col*C}" y="${14+row*C}" width="10" height="10" rx="2" fill="${v?'var(--g)':'var(--soft)'}"${v?` fill-opacity="${op}"`:k>T?' opacity=".45"':''}><title>${fd(k)}: ${v} ${tr('pág.')}</title></rect>`}
  return`<svg class="hm" viewBox="0 0 ${(last+1)*C} ${14+7*C}" role="img" aria-label="${tr('Calendário de leitura')} ${y}">${mon}${cells}</svg>
  <div class="lg"><span>${tr('Menos')}</span>${[0,.32,.55,.8,1].map(o=>`<span><i style="background:${o?'var(--g)':'var(--soft)'};opacity:${o||1}"></i></span>`).join('')}<span>${tr('Mais')}</span></div>`}
function monthBars(y){const c=Array(12).fill(0),o=Array(12).fill(0);S.sessions.forEach(x=>{const yy=+x.d.slice(0,4),mm=+x.d.slice(5,7)-1;if(yy===y)c[mm]+=x.p;else if(yy===y-1)o[mm]+=x.p});
  const mx=Math.max(1,...c,...o);
  return`<div class="mb">${c.map((v,i)=>`<div title="${v} / ${o[i]}">${v?cmp(v):''}<div class="p"><i class="o" style="height:${Math.round(o[i]/mx*90)}px"></i><i style="height:${Math.round(v/mx*90)}px"></i></div>${new Date(y,i,1).toLocaleDateString(LG,{month:'narrow'})}</div>`).join('')}</div>
  <div class="lg"><span><i style="background:var(--g)"></i>${y}</span><span><i style="background:var(--bar)"></i>${y-1}</span></div>`}
// Ritmo da meta: livros acumulados x linha ideal
function goalPace(y,read){const g=S.yg[y]||0;if(!g)return`<p class="ba" style="margin:8px 0 0">${tr('Defina uma meta de livros para ver o ritmo.')}</p>`;
  const D=(new Date(y+1,0,1)-new Date(y,0,1))/864e5,di=d=>Math.round((new Date(d+'T00:00:00')-new Date(y,0,1))/864e5);
  const fin=read.map(b=>b.reads.filter(r=>ry(r)===y&&r.f.length===10).map(r=>r.f).sort()[0]).filter(Boolean).sort();
  const T=today(),end=y<CY?D:y>CY?0:di(T)+1,W=300,H=110,top=Math.max(g,read.length)*1.08,X=i=>(i/D*W).toFixed(1),Y=n=>(H-n/top*H).toFixed(1);
  let pth=`M0 ${H}`,n=read.length-fin.length;pth=`M0 ${Y(n)}`;for(const f of fin){const x=X(di(f));pth+=` H${x} V${Y(++n)}`}pth+=` H${X(end)}`;
  let st='';if(y===CY){const df=Math.round(read.length-g*end/D);st=df===0?tr('No ritmo da meta'):df>0?(df===1?tr('Adiantado em 1 livro'):tr('Adiantado em {n} livros',{n:df})):(df===-1?tr('Atrasado em 1 livro'):tr('Atrasado em {n} livros',{n:-df}))}
  return`${st?`<p class="hl" style="margin-top:6px"><b>${st}</b></p>`:''}<svg viewBox="-2 -4 ${W+4} ${H+8}" class="hm" role="img" aria-label="${tr('Ritmo da meta')}">
  <line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="var(--line)"/><line x1="0" y1="${H}" x2="${W}" y2="${Y(g)}" stroke="var(--bar)" stroke-width="2" stroke-dasharray="5 4"/>
  ${end?`<path d="${pth}" fill="none" stroke="var(--g)" stroke-width="2.5" stroke-linejoin="round"/>`:''}<text x="${W}" y="${+Y(g)-5}" text-anchor="end" font-size="10" fill="var(--mute)">${g}</text></svg>
  <div class="lg"><span><i style="background:var(--g)"></i>${tr('Você')}</span><span><i style="background:var(--bar)"></i>${tr('Ideal')}</span></div>`}
function viewStats(){
  const ys=yearsList(),chips=`<div class="chips">${yChips(ys,syear,'syear')}<button class="chip ${syear===0?'on':''}" data-a="syear" data-v="0">${tr('Tudo')}</button></div>`;
  const sb=`<button class="btn ghost" style="margin-top:14px" data-a="sess">${tr('Ver sessões de leitura')}</button>`;
  if(!syear){const rb=S.books.filter(b=>b.reads.some(r=>r.f)),nr=S.books.reduce((t,b)=>t+b.reads.filter(r=>r.f).length,0),pg=S.sessions.reduce((t,x)=>t+x.p,0);
    const au=new Set(rb.map(b=>b.author)).size,rt=rb.filter(b=>b.rating),avg=rt.length?(rt.reduce((t,b)=>t+b.rating,0)/rt.length).toFixed(1):'–';
    const py={};S.sessions.forEach(x=>{const y=x.d.slice(0,4);py[y]=(py[y]||0)+x.p});const pk=Object.keys(py).sort(),pm=Math.max(1,...Object.values(py));
    return`<h1>${tr('Progresso')}</h1>${chips}<div class="card"><h3>${tr('Todos os tempos')}</h3>
    <div class="stg"><div><b>${rb.length}</b><span>${tr('Livros lidos')}</span></div><div><b>${nr}</b><span>${tr('Leituras terminadas')}</span></div><div><b>${au}</b><span>${tr('Autores')}</span></div>
    <div><b>${fmtN(pg)}</b><span>${tr('Páginas lidas')}</span></div><div><b>${avg}</b><span>${tr('Nota média')}</span></div><div><b>${streakMax()}</b><span>${tr('Maior sequência')}</span></div></div></div>
    ${pk.length?`<div class="card"><h3>${tr('Páginas por ano')}</h3><div class="mb">${pk.map(y=>`<div>${cmp(py[y])}<div class="p"><i style="height:${Math.round(py[y]/pm*90)}px;width:60%"></i></div>${y}</div>`).join('')}</div></div>`:''}${sb}`}
  const read=readIn(syear),cur=streakNow(),dd=daySet(syear+'-').size;
  return`<h1>${tr('Progresso')}</h1>${chips}${yearCard(read,syear)}
  <div class="card"><h3>${tr('Calendário de leitura')}</h3>
  <p class="hl" style="margin-top:6px">${syear===CY&&cur?`<b>🔥 ${nDays(cur)}</b> · `:''}${tr('Recorde: {n} dias',{n:streakMax(syear+'-')})} · ${tr('Dias com leitura: {n}',{n:dd})}</p>${heatmap(syear)}</div>
  <div class="card"><h3>${tr('Páginas por mês')}</h3>${monthBars(syear)}</div>
  <div class="card"><h3>${tr('Ritmo da meta')}</h3>${goalPace(syear,read)}</div>${byYear(syear)}${sb}`}
function sessHTML(){const L=S.sessions.filter(x=>!syear||x.d.startsWith(syear+'-')).sort((a,b)=>a.d<b.d?1:a.d>b.d?-1:a.id<b.id?1:-1);
  return`<div class="sh" data-a="close"><div><h2>${tr('Sessões de leitura')}${syear?' · '+syear:''}</h2><p class="ba" style="margin:-6px 0 14px">${tr('Editar sessões muda só as estatísticas, não a página do livro.')}</p>
  ${L.length?L.map(x=>{const b=byId(x.b);return`<div class="ss"><input type="date" data-a="sd" data-id="${x.id}" value="${x.d}" max="${today()}" aria-label="${fd(x.d)}"><div class="m">${esc(b?b.title:'—')}</div><input type="number" min="0" inputmode="numeric" data-a="sp" data-id="${x.id}" value="${x.p}" aria-label="${tr('Páginas')}"><button data-a="sdel" data-id="${x.id}" class="${arm===x.id?'arm':''}" aria-label="${tr(arm===x.id?'Toque de novo para excluir':'Excluir')}">${arm===x.id?tr('Toque de novo'):'✕'}</button></div>`}).join(''):`<p class="empty">${tr('Nenhuma sessão registrada.')}</p>`}
  </div></div>`}
// Listas do usuário: linha com a capa do primeiro livro, nome e contagem
const lcount=B=>{const n=B.length,r=B.filter(b=>b.reads.some(x=>x.f)).length;return(n===1?tr('1 livro'):tr('{n} livros',{n}))+(r?' · '+(r===1?tr('1 lido'):tr('{n} lidos',{n:r})):'')};
const lthumb=(B,fav)=>B[0]?cover(B[0]):`<div class="cv" style="background:${fav?'#d64545':'var(--line)'}">${fav?'♥':'≡'}</div>`;
const listRow=(x,act)=>`<button class="row" data-a="${act}" data-v="${x.id}">${lthumb(x.B,x.id===FAV)}<div class="m"><div class="bt">${x.priv?'🔒 ':''}${esc(x.name)}</div><div class="ba">${lcount(x.B)}</div></div><span class="ba">›</span></button>`;
const myLists=()=>[{id:FAV,name:tr('Favoritos'),B:booksOf(FAV,S.books)},...S.lists.map(L=>({id:L.id,name:L.name,priv:L.priv,B:booksOf(L,S.books)}))];
// Livros de uma lista em grade (capas, como a Biblioteca) ou em lista (linhas com a nota). A escolha fica no aparelho.
let lvMode=localStorage.getItem('xiloLv')==='l'?'l':'g';
const GRID_I='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>',
  LIST_I='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>';
const viewToggle=()=>`<div class="vt" role="group" aria-label="${tr('Mostrar como')}">${[['g',GRID_I,'Grade'],['l',LIST_I,'Lista']].map(([m,i,n])=>`<button data-a="lvmode" data-v="${m}" aria-pressed="${lvMode===m}" aria-label="${tr(n)}">${i}</button>`).join('')}</div>`;
function viewList(){const L=lview===FAV?null:S.lists.find(x=>x.id===lview);if(!L&&lview!==FAV){lview=null;return viewLists()}
  const B=booksOf(L||FAV,S.books);
  const books=lvMode==='g'?`<div class="grid">${B.map(b=>`<button class="bk" data-a="open" data-id="${b.id}">${cover(b)}<div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author)}</div></button>`).join('')}</div>`
    :B.map(b=>`<button class="row" data-a="open" data-id="${b.id}">${cover(b)}<div class="m"><div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author)}</div></div>${stars(b.rating)}</button>`).join('');
  return`<button class="lnk" style="margin:0 0 14px" data-a="lback">‹ ${tr('Listas')}</button>
  <div class="lhead"><h1>${L&&L.priv?'🔒 ':''}${esc(L?L.name:tr('Favoritos'))}</h1>${L?`<button class="hrt" style="font-size:20px;color:var(--mute)" data-a="lren" aria-label="${tr('Editar lista')}">✎</button>`:''}</div>
  <div class="lbar"><p class="ba m0">${lcount(B)}${L&&L.priv?' · '+tr('Só você vê'):''}</p>${B.length?viewToggle():''}</div>
  ${L?`<button class="btn" style="margin:0 0 16px" data-a="lpick">+ ${tr('Adicionar livros')}</button>`:''}
  ${B.length?books:`<p class="empty">${tr(L?'Lista vazia. Toque em Adicionar livros para buscar na sua biblioteca ou no catálogo Xilo.':'Toque no coração de um livro para ele aparecer aqui.')}</p>`}`}
function viewLists(){if(lview)return viewList();
  return`<h1>${tr('Listas de leitura')}</h1>${myLists().map(x=>listRow(x,'lopen')).join('')}<button class="btn ghost" style="margin:0 0 8px" data-a="lnew">+ ${tr('Nova lista')}</button>`}
// Livros do ano (no Progresso): lendo, quero ler, lidos e abandonados
function byYear(year){
  const lastF=b=>b.reads.filter(r=>ry(r)===year).map(r=>r.f).sort().pop()||'';
  const cur=year===CY,read=S.books.filter(b=>b.reads.some(r=>ry(r)===year)).sort((x,y)=>lastF(y).localeCompare(lastF(x))),rd=cur?S.books.filter(b=>b.status==='reading'):[],wt=year>=CY?S.books.filter(b=>b.status==='want'&&planY(b)===year):[],dr=S.books.filter(b=>b.status==='dropped'&&b.year===year);
  const sec=(t,l,r)=>l.length?`<h3>${t}</h3>${l.map(b=>`<button class="row" data-a="open" data-id="${b.id}">${cover(b)}<div class="m"><div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author)}</div></div>${r(b)}</button>`).join('')}`:'';
  return`<h2>${read.length===1?tr('1 lido em {y}',{y:year}):tr('{a} lidos em {y}',{a:read.length,y:year})}</h2>
  ${sec(tr('Lendo'),rd,b=>`${isRe(b)?`<span class="ba">${tr('Relendo')}</span>`:''}<span class="pill">${b.page}/${b.pages}</span>`)}${sec(tr('Quero ler'),wt,()=>'')}${sec(tr('Lidos'),read,b=>(b.fav?'<span style="color:#d64545">♥</span>':'')+stars(b.rating))}${sec(tr('Abandonados'),dr,b=>`<span class="ba">${b.page}/${b.pages}</span>`)}
  ${read.length+rd.length+wt.length+dr.length?'':'<p class="empty">'+tr('Nada por aqui neste ano.')+'</p>'}`}
// Cada camada aberta (amigo, ficha, edição, câmera) ganha uma entrada no histórico; "voltar" fecha a de cima
let hd=0,skipPop=0;
const layers=()=>(lview?1:0)+(fview&&fview.list?1:0)+(fview?1:0)+(sheet?1:0)+(sheet==='edit'?1:0)+(scanOn?1:0);
function syncHist(){const d=layers();if(d>hd){while(hd<d){hd++;history.pushState({xl:hd},'')}}else if(d<hd){skipPop++;history.go(d-hd);hd=d}}
addEventListener('popstate',()=>{if(skipPop){skipPop--;return}if(!hd)return;hd--;
  if(scanOn){stopScan();return}
  if(sheet==='edit')sheet=draft&&draft.editId||null;else if(sheet){sheet=null;arm=null}else if(fview&&fview.list){fview.list=null}else if(fview){fview=null;arm=null}else if(lview){lview=null;arm=null}
  render()});
function render(){
  $('nav').hidden=!authed();
  if(!ready){$('#app').innerHTML='<div class="boot" role="status" aria-label="'+tr('Carregando…')+'">'+LOGO(72)+'</div>';return}
  if(!authed()){$('#sheet').innerHTML='';$('#app').innerHTML=loginView();return}
  // Um redesenho no meio da digitação (dados chegando) não pode tirar o foco nem o cursor da busca
  const fa=document.activeElement,fk=fa&&fa.tagName==='INPUT'&&['ls','ps','lauq'].includes(fa.dataset.a)?fa.dataset.a:'';
  ringAnim=null;$('#app').innerHTML=tab==='week'?viewWeek():tab==='lib'?viewLib():tab==='stats'?viewStats():tab==='friends'?viewFriends():viewLists();
  if(ringAnim)animateRing();
  if(fk){const i=$(`#app input[data-a=${fk}]`);if(i){i.focus();const n=i.value.length;try{i.setSelectionRange(n,n)}catch(e){}}}
  document.body.dataset.tab=tab;document.querySelectorAll('nav button').forEach(b=>{const on=b.dataset.v===tab;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});navBadge();renderSheet();syncHist()}
// Redesenhar a ficha (ex.: abrir uma seção) não repete a animação de entrada nem volta a rolagem ao topo
let lastSheet=null;
function renderSheet(){const el=$('#sheet'),pb=el.querySelector&&el.querySelector('.sh>div'),st=pb?pb.scrollTop:0,same=sheet!=null&&sheet===lastSheet;
  drawSheet();lastSheet=sheet;const sh=el.querySelector&&el.querySelector('.sh');
  if(sh){if(!same)sh.classList.add('anim');else if(sh.firstElementChild)sh.firstElementChild.scrollTop=st}}
// Quem vê a lista: amigos (users/{uid}/lists) ou só eu (users/{uid}/plists, que as regras não deixam amigos lerem)
const lvisHTML=f=>`<label id="lb-5">${tr('Quem vê')}</label><div role="group" aria-labelledby="lb-5" class="seg"><button data-a="lpv" data-v="0" class="${f.priv?'':'on'}">${tr('Amigos')}</button><button data-a="lpv" data-v="1" class="${f.priv?'on':''}">🔒 ${tr('Só eu')}</button></div>
  <p class="ba" style="margin:8px 0 0">${tr(f.priv?'Lista privada: não aparece no seu perfil para os amigos.':'Seus amigos veem esta lista no seu perfil. Favoritos sempre aparece para eles.')}</p>`;
function lpRows(){const L=S.lists.find(x=>x.id===lview);if(!L)return'';const q=nz(lpq);
  const B=S.books.filter(b=>!q||nz(b.title+' '+b.author).includes(q)),cat=catBlock(lpcat,'lpcat');
  return(cat?`<div style="font-size:12px;font-weight:700;color:var(--mute);margin:4px 0 8px">${tr('Na sua biblioteca')}</div>`:'')+(B.length?B.map(b=>{const on=hasBook(L,b.id);return`<button class="row" data-a="lpt" data-id="${b.id}" aria-pressed="${on}">${cover(b)}<div class="m"><div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author)}</div></div><span class="sb${on?' pr':''}" style="min-width:34px;text-align:center">${on?'✓':'+'}</span></button>`}).join(''):`<p class="${cat?'ba':'empty'}">${tr('Nada encontrado.')}</p>`)+cat}
function drawSheet(){drawSheet0();const d=$('#sheet>.sh>div');if(d&&!d.querySelector(':scope>.grab'))d.insertAdjacentHTML('afterbegin',`<button class="grab" data-a="close2" aria-label="${tr('Fechar')}"></button>`)}
function drawSheet0(){
  const el=$('#sheet');if(!sheet){if(story)closeStory();el.innerHTML='';return}
  if(sheet==='new'&&draft.cid&&!draft.full){const d=draft,meta=[d.pub,d.pyear||'',d.ed].filter(Boolean).map(esc).join(' · '),gn=gnames(d.gen);
    el.innerHTML=`<div class="sh" data-a="close"><div><h2>${tr('Adicionar livro')}</h2>
    <div class="row" style="align-items:flex-start;margin:0">${safeU(d.cover)?`<img src="${safeU(d.cover)}" alt="" referrerpolicy="no-referrer" data-t="${esc(d.title)}" style="width:60px;height:90px;object-fit:cover;border-radius:6px;flex:none">`:'<span class="cv" style="width:60px;height:90px;display:grid;place-items:center;background:var(--line);border-radius:6px;flex:none">▣</span>'}
    <div class="m"><div class="bt" style="font-size:16px">${esc(d.title)}</div><div class="ba">${esc(d.author)}${+d.pages>0?' · '+tr('{n} págs.',{n:d.pages}):''}</div>${meta?`<div class="ba">${meta}</div>`:''}${gn?`<div class="ba">${esc(gn)}</div>`:''}
    <div class="ba" style="color:var(--g);font-weight:600;margin-top:4px">✓ ${d.srcLabel&&d.fromFriend?tr('Dados de: {s}',{s:esc(d.srcLabel)}):tr('no catálogo Xilo')}</div></div></div>
    <div style="display:flex;gap:16px;margin-top:8px"><button class="lnk" data-a="dfull">${tr('Corrigir dados')}</button><button class="lnk" data-a="dclear">${tr('Escolher outro livro')}</button></div>
    ${+d.pages>0?'':`<label for="f-pages">${tr('Páginas')}</label><input id="f-pages" data-f="pages" type="number" min="1" inputmode="numeric" value="${esc(d.pages)}">`}
    ${addStatus(d)}
    ${addTail(d)}</div></div>`;return}
  if(sheet==='new'){const d=draft;
    el.innerHTML=`<div class="sh" data-a="close"><div><h2>${tr('Novo livro')}</h2>
    <label id="lb-6" style="margin-top:0">${tr('Buscar por título, autor ou ISBN')}</label><div role="group" aria-labelledby="lb-6" class="hrow"><input data-a="q" placeholder="${tr('Título, autor ou ISBN')}" value="${esc(d.q||'')}" autocomplete="off">${CAM?`<button style="flex:none;width:46px;display:grid;place-items:center;background:var(--soft);border:1px solid var(--line);border-radius:12px" data-a="scan" aria-label="${tr('Escanear código de barras')}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg></button>`:''}</div><div id="res">${resHTML(d.res)}</div><label>${tr('Ou preencha manualmente')}</label>
    <label class="cvu" style="margin:0"><span class="cv" style="${d.cover?'':'background:var(--line)'}">${d.cover?`<img src="${d.cover}" alt="" referrerpolicy="no-referrer" data-t="${esc(d.title||'?')}">`:'▣'}</span><span><b>${tr('Capa')}</b><br><span class="ba">${tr('Escolher uma foto')}</span></span><input type="file" accept="image/*" data-a="file" hidden></label><input data-a="curl" type="url" inputmode="url" placeholder="${tr('Ou cole o link de uma imagem')}" autocomplete="off" style="margin-top:8px">
    <label for="f-title">${tr('Título')}</label><input id="f-title" data-f="title" value="${esc(d.title)}"><label for="f-author">${tr('Autor')}</label><input id="f-author" data-f="author" value="${esc(d.author)}">
    <label for="f-pages">${tr('Páginas')}</label><input id="f-pages" data-f="pages" type="number" min="1" inputmode="numeric" value="${esc(d.pages)}">
    ${d.srcLabel?`<p class="ba" style="margin-top:10px">${tr('Dados de: {s}. Revise e complete antes de adicionar.',{s:esc(d.srcLabel)})}</p>`:''}${d.cid?`<p class="ba" style="margin-top:10px">${tr('no catálogo Xilo')}</p>`:''}
    ${addStatus(d)}
    ${secH('det',tr('Mais detalhes'),detHint(d),()=>detHTML(d,{isbn:!d.cid,desc:!d.cid}))}
    ${addTail(d)}</div></div>`;return}
  if(sheet==='sess'){el.innerHTML=sessHTML();return}
  if(sheet==='delacct'){el.innerHTML=`<div class="sh" data-a="close"><div><h2>${tr('Excluir minha conta')}</h2>
    <p style="margin:0 0 8px">${tr('Isto apaga de vez:')}</p><ul class="ba" style="margin:0 0 10px;padding-left:18px;line-height:1.5"><li>${tr('sua biblioteca, leituras, sessões, notas, metas e listas;')}</li><li>${tr('seu perfil e suas amizades (você sai da lista dos seus amigos);')}</li><li>${tr('pedidos de amizade, empréstimos registrados no app e sugestões de correção;')}</li><li>${tr('seu login no Xilo Lib.')}</li></ul>
    <p class="ba" style="margin:0 0 12px">${tr('Os livros que você cadastrou continuam no catálogo compartilhado, sem o seu nome. Não dá para desfazer: se quiser guardar uma cópia, baixe seus dados antes.')}</p>
    <button class="btn soft" data-a="export"${delBusy?' disabled':''}>${tr('Baixar meus dados')}</button>
    <label for="in-dconf">${tr('Para confirmar, digite {w}',{w:CONFIRM_WORD})}</label><input id="in-dconf" data-a="dconf" value="${esc(dconf)}" autocomplete="off" autocapitalize="characters" spellcheck="false"${delBusy?' disabled':''}>${isGoogleUser()?'':`<label for="dpw">${tr('Sua senha')}</label><input id="dpw" type="password" autocomplete="current-password"${delBusy?' disabled':''}>`}
    <button class="btn" style="background:#c0392b" data-a="delgo"${delBusy||!confirmOk(dconf)?' disabled':''}>${delBusy?esc(delStep||tr('Excluindo…')):tr('Excluir minha conta')}</button>
    <button class="btn ghost" data-a="close2"${delBusy?' disabled':''}>${tr('Cancelar')}</button></div></div>`;return}
  if(sheet==='lfilt'){el.innerHTML=lfiltSheet();return}
  if(sheet==='qlog'){el.innerHTML=qlogSheet();return}
  if(sheet==='goal'){el.innerHTML=goalSheet();return}
  if(sheet==='lname'){const f=lform;el.innerHTML=`<div class="sh" data-a="close"><div><h2>${tr(f.id?'Editar lista':'Nova lista')}</h2><label for="lnm" style="margin-top:0">${tr('Nome')}</label><input id="lnm" maxlength="40" value="${esc(f.name)}" placeholder="${tr('Ex.: TikTok, Clube do livro')}" autocomplete="off">${lvisHTML(f)}
    <button class="btn" data-a="lsave">${tr(f.id?'Salvar':'Criar lista')}</button><button class="btn ghost" data-a="lcancel">${tr('Cancelar')}</button>
    ${f.id?`<button class="btn alt danger" style="margin-top:22px" data-a="ldel">${tr(arm==='ld'?'Toque de novo para apagar a lista':'Apagar lista')}</button><p class="ba tc">${tr('Apagar a lista não apaga os livros.')}</p>`:''}</div></div>`;return}
  if(sheet==='lpick'){const L=S.lists.find(x=>x.id===lview);if(!L){sheet=null;el.innerHTML='';return}el.innerHTML=`<div class="sh" data-a="close"><div><h2>${tr('Adicionar à lista {n}',{n:esc(L.name)})}</h2><input data-a="lpq" type="search" placeholder="${tr('Buscar livros, autores ou ISBN')}" aria-label="${tr('Buscar livros, autores ou ISBN')}" value="${esc(lpq)}" autocomplete="off"><div id="lpr" style="margin-top:10px">${lpRows()}</div><button class="btn" data-a="close2">${tr('Pronto')}</button></div></div>`;return}
  if(sheet==='edit'){const d=draft;el.innerHTML=`<div class="sh" data-a="close"><div><h2>${tr('Editar livro')}</h2>
    <label class="cvu" style="margin:0"><span class="cv" style="${d.cover?'':'background:var(--line)'}">${d.cover?`<img src="${d.cover}" alt="" referrerpolicy="no-referrer" data-t="${esc(d.title||'?')}">`:'▣'}</span><span><b>${tr('Capa')}</b><br><span class="ba">${tr('Escolher uma foto')}</span></span><input type="file" accept="image/*" data-a="file" hidden></label><input data-a="curl" type="url" inputmode="url" placeholder="${tr('Ou cole o link de uma imagem')}" autocomplete="off" style="margin-top:8px">
    ${d.cover?`<button class="lnk" style="margin-top:8px" data-a="ecv">${tr('Remover capa')}</button>`:''}
    <label for="f-title">${tr('Título')}</label><input id="f-title" data-f="title" value="${esc(d.title)}"><label for="f-author">${tr('Autor')}</label><input id="f-author" data-f="author" value="${esc(d.author)}">
    <label for="f-pages">${tr('Páginas')}</label><input id="f-pages" data-f="pages" type="number" min="1" inputmode="numeric" value="${esc(d.pages)}">
    ${secH('det',tr('Mais detalhes'),detHint(d),()=>detHTML(d,{isbn:!(byId(d.editId)||{}).isbn,desc:d.desc!=null}))}
    ${(byId(d.editId)||{}).cid?`<p class="ba" id="catnote" style="margin-top:14px">${catNote((byId(d.editId)||{}).cid)}</p>`:''}<button class="btn" data-a="esave" ${d.title.trim()&&+d.pages>0?'':'disabled'}>${tr('Salvar alterações')}</button><button class="btn ghost" data-a="ecancel">${tr('Cancelar')}</button></div></div>`;return}
  if(sheet==='notif'){el.innerHTML=notifSheet();return}
  if(sheet==='rep'&&rep){el.innerHTML=repSheet();return}
  if(sheet==='settings'){el.innerHTML=setSheet();return}
  if(sheet==='imp'&&imp){el.innerHTML=impSheet();return}
  if(sheet==='nocov'&&ncv){el.innerHTML=ncvSheet();return}
  if(sheet==='admin'&&adm){el.innerHTML=adminSheet(adm,{esc,tr,back:`<button class="lnk" style="margin:0 0 10px" data-a="settings">‹ ${tr('Configurações')}</button>`},{linking:admLinking});return}
  if(sheet==='blocked'){el.innerHTML=blockedSheet();return}
  if(sheet==='prof'&&pdraft){const d=pdraft;el.innerHTML=`<div class="sh" data-a="close"><div><h2>${tr('Editar perfil')}</h2>
    <div class="phrow">${av(me&&me.photo,d.name,72)}<div><label class="btn phbtn"><input type="file" data-a="phfile" accept="image/*" hidden>${tr(me&&me.photo?'Trocar foto':'Escolher foto')}</label>${me&&me.photo?`<button class="btn ghost phbtn" data-a="phrm">${tr('Remover foto')}</button>`:''}</div></div>
    <label for="pnm" style="margin-top:0">${tr('Nome')}</label><input id="pnm" data-a="pnm" maxlength="60" value="${esc(d.name)}" autocomplete="name">
    <label for="pbio">${tr('Bio')}</label><textarea id="pbio" data-a="pbio" maxlength="${BIO_MAX}" rows="3" placeholder="${tr('Ex.: Leio fantasia e clássicos. Clube do livro às quintas.')}">${esc(d.bio)}</textarea>
    <div class="ba" style="display:flex;justify-content:space-between;margin-top:6px"><span>${tr('Todo mundo no Xilo vê.')}</span><span id="pbioc">${d.bio.length}/${BIO_MAX}</span></div>
    <h3>${tr('Redes')}</h3><p class="ba" style="margin:-6px 0 8px">${tr('Só seus amigos veem.')}</p>
    ${NETS.map(n=>`<label class="netin"><span class="ni">${netIcon(n,17)}</span><span class="nn">${esc(netName(n))}</span><input data-a="pnet" data-k="${n.k}" value="${esc(d.links[n.k]||'')}" placeholder="${n.url?'@'+tr('usuário'):tr('link do perfil')}" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url"></label>`).join('')}
    <button class="btn" data-a="psave">${tr('Salvar')}</button><button class="btn ghost" data-a="pcancel">${tr('Cancelar')}</button></div></div>`;return}
  if(sheet==='qr'){el.innerHTML=`<div class="sh" data-a="close"><div class="tc"><h2>${tr('Meu QR code')}</h2><p class="ba">${tr('Mostre este código para um amigo escanear, ou envie o link.')}</p>
    <div style="background:#fff;border-radius:18px;padding:14px;display:inline-block;margin:10px 0">${qrImg?`<img src="${qrImg}" alt="QR" style="width:220px;height:220px;image-rendering:pixelated;display:block">`:`<div style="width:220px;height:220px;display:grid;place-items:center;color:#68736d">${tr('Carregando…')}</div>`}</div>
    <p class="ba" style="word-break:break-all">${esc(inviteURL())}</p><button class="btn" data-a="share">${tr('Compartilhar convite')}</button></div></div>`;return}
  if(sheet==='story'){const b=story&&byId(story.bid);if(!b){closeStory();sheet=null;el.innerHTML='';return}
    el.innerHTML=ST.sheetHTML({style:story.style,url:story.urls[story.style]||'',alt:tr('Imagem para os stories: {t}',{t:b.title}),tr,canShare:canShareFiles(),esc,link:!!b.cid});return}
  if(story)closeStory();
  const b=byId(sheet);if(!b){sheet=null;el.innerHTML='';return}
  const lp=S.sessions.filter(x=>x.b===b.id).reduce((t,x)=>t+x.p,0);
  const sec=(k,title,hint,body)=>`<div class="sec"><button class="sum" data-a="sec" data-v="${k}" aria-expanded="${!!secOpen[k]}"><span>${title}</span><span class="ba">${secOpen[k]?'':hint}</span><i aria-hidden="true">›</i></button>${secOpen[k]?`<div class="secb">${body()}</div>`:''}</div>`;setTimeout(()=>{popUI=null});
  el.innerHTML=`<div class="sh" data-a="close"><div><div class="row" style="border:0">${cover(b)}<div class="m"><h2 class="m0">${esc(b.title)}</h2><div class="ba">${esc(b.author)} · ${tr('{n} páginas',{n:b.pages})}</div></div><button class="hrt ${b.fav?'y':''}${popUI==='fav'?' pop':''}" data-a="fav" aria-pressed="${b.fav}" aria-label="${tr('Favorito')}">♥</button>${canStory()||b.cid?`<button class="hrt" style="color:var(--mute)" data-a="bshare" aria-label="${tr('Compartilhar livro')}">${SHARE_I}</button>`:''}<button class="hrt" style="font-size:20px;color:var(--mute)" data-a="edit" aria-label="${tr('Editar livro')}">✎</button></div>
  <label id="lb-7">${tr('Avaliação')}</label><div role="group" aria-labelledby="lb-7" class="stars">${[1,2,3,4,5].map(i=>`<button data-a="rate" data-v="${i}" class="${i<=b.rating?'y':''}${popUI==='r'+i?' pop':''}" aria-label="${i}/5">★</button>`).join('')}</div>
  <label id="lb-8">${tr('Status')}</label><div role="group" aria-labelledby="lb-8" class="seg">${[['want',tr('Quero ler')],['reading',tr(b.status==='read'?'Reler':'Lendo')],['read',tr('Lido')],['dropped',tr('Abandonado')]].map(s=>`<button data-a="st" data-v="${s[0]}" class="${b.status===s[0]?'on':''}">${s[1]}</button>`).join('')}</div>
  ${b.status==='reading'?`<label id="lb-9">${tr('Registrar leitura: estou na página')}</label><p class="ba pgs" id="pg-s">${tr('Página {a} de {b}',{a:b.page,b:b.pages})}${eta(b)?' · '+eta(b):''}</p><div role="group" aria-labelledby="lb-9" class="hrow"><input id="pg" type="number" min="0" max="${b.pages}" value="${pgDraft??b.page}" inputmode="numeric" aria-describedby="pg-s"><button class="btn" style="width:auto;margin:0;padding:0 18px" data-a="log">${tr('Salvar')}</button></div>
  <div class="chips" style="margin:8px 0 0">${[0,1].map(i=>`<button class="chip ${logDay===i?'on':''}" data-a="lday" data-v="${i}" aria-pressed="${logDay===i}">${tr(i?'Ontem':'Hoje')}</button>`).join('')}</div>`:''}
  ${b.status==='want'?`<label id="lb-10">${tr('Quero ler em')}</label><div role="group" aria-labelledby="lb-10" class="chips flat">${[CY,CY+1,CY+2].map(y=>`<button class="chip ${planY(b)===y?'on':''}" data-a="plan" data-v="${y}" aria-pressed="${planY(b)===y}">${y===CY?tr('Este ano'):y}</button>`).join('')}</div>`:''}
  ${b.status==='dropped'?`<p class="ba" style="margin:10px 0 0">${tr('Parou na página {a} de {b}',{a:b.page,b:b.pages})}</p>`:''}
  <label id="lb-11">${tr('Listas')}</label><div role="group" aria-labelledby="lb-11" class="chips flat"><button class="chip ${b.fav?'on':''}" data-a="fav" aria-pressed="${b.fav}">♥ ${tr('Favoritos')}</button>${S.lists.map(L=>`<button class="chip ${hasBook(L,b.id)?'on':''}" data-a="lmem" data-v="${L.id}" aria-pressed="${hasBook(L,b.id)}">${L.priv?'🔒 ':''}${esc(L.name)}</button>`).join('')}<button class="chip" data-a="lnew">+ ${tr('Nova lista')}</button></div>
  ${sec('about',tr('Sobre o livro'),detHint(b),()=>aboutHTML(b))}
  ${sec('hist',tr('Histórico de leitura'),tm(timesRead(b)),()=>`${b.reads.length?`<label>${tr('Leituras')}</label>${b.reads.map((r,i)=>`<div class="rd"><span>${tr('Início')}<input type="date" data-a="rd" data-i="${i}" data-k="s" value="${r.s}" max="${today()}"></span><span>${r.x?`${tr('Fim')}<em>${tr('Abandonado em {d}',{d:fd(r.x)})}</em>`:r.f?`${tr('Fim')}${r.f.length===4?' ('+r.f+')':''}<input type="date" data-a="rd" data-i="${i}" data-k="f" value="${r.f.length===10?r.f:''}" max="${today()}">`:`${tr('Fim')}<em>${tr('em andamento')}</em>`}</span></div>`).join('')}`:''}
  <label id="lb-12">${tr('Vezes lido')}</label><div role="group" aria-labelledby="lb-12" style="display:flex;align-items:center;gap:10px"><button class="chip" style="margin:0;width:40px;padding:8px 0" data-a="rc" data-v="-" aria-label="−" ${b.prev?'':'disabled'}>−</button><b style="flex:1;text-align:center">${tm(timesRead(b))}</b><button class="chip" style="margin:0;width:40px;padding:8px 0" data-a="rc" data-v="+" aria-label="+">+</button></div><p class="ba" style="margin:6px 0 0">${tr('Use + para somar leituras de antes do app.')}</p>`)}
  ${sec('note',tr('Notas'),esc((S.notes[b.id]||'').slice(0,40)),()=>`<textarea data-a="note" placeholder="${tr('Suas impressões, citações…')}">${esc(S.notes[b.id]||'')}</textarea>`)}
  ${sec('fmt',tr('Formatos'),b.fmts.map(k=>FM[k][1]).join(', ')||tr('Não tenho'),()=>`<div class="seg">${Object.keys(FM).map(k=>`<button data-a="bf" data-v="${k}" class="${b.fmts.includes(k)?'on':''}">${FM[k][0]} ${FM[k][1]}</button>`).join('')}<button data-a="bf" data-v="x" class="${b.fmts.length?'':'on'}">${tr('Não tenho')}</button></div>`)}
  ${sec('lend',tr('Empréstimo'),b.lent?tr('Emprestado para {n}',{n:esc(b.lentTo&&b.lentTo.name||tr('alguém'))}):'',()=>`${b.lent?`<div class="row" style="background:var(--soft);box-shadow:none;margin:0"><div class="m"><div class="bt">${tr('Emprestado para {n}',{n:esc(b.lentTo&&b.lentTo.name||tr('alguém'))})}</div>${b.lentAt?`<div class="ba">${tr('desde {d}',{d:fd(b.lentAt)})}</div>`:''}</div><button class="sb pr" data-a="ret">${tr('Devolvido')}</button></div>`
    :`<select data-a="lendto"><option value="">${tr('Emprestar para…')}</option>${friendsSorted().map(f=>`<option value="${f.uid}">${esc(f.name)}</option>`).join('')}<option value="_o"${lendOther===b.id?' selected':''}>${tr('Outra pessoa…')}</option></select>
    ${lendOther===b.id?`<div style="display:flex;gap:8px;margin-top:8px"><input id="lname" placeholder="${tr('Nome')}" autocomplete="off"><button class="btn" style="width:auto;margin:0;padding:0 18px" data-a="lendo">${tr('Emprestar')}</button></div>`:''}`}`)}
  <button class="rmv${arm===b.id?' arm':''}" data-a="del"><b><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z M9 10h6"/></svg></b><span>${arm===b.id?(lp?tr('Remover livro e {n} páginas',{n:lp}):tr('Toque de novo para remover')):tr('Remover da minha biblioteca')}<small>${arm===b.id?tr('O livro sai só da sua biblioteca e continua no catálogo do Xilo Lib.')+(lp?' '+tr('As {n} páginas lidas deste livro sairão das suas estatísticas. Para mantê-las, marque como Abandonado.',{n:lp}):''):tr('Continua no catálogo do Xilo Lib')}</small></span></button>${b.cid?`<button class="lnk" style="display:block;margin:6px auto 0;color:var(--mute)" data-a="rep" data-k="book">${tr('Denunciar capa ou descrição')}</button>`:''}</div></div>`}
// Antes de cadastrar: a edição já está no catálogo? (js/books/duplicates.js)
// A mesma edição liga direto ao registro existente; parecidas viram sugestões, sem bloquear. Sem conexão, segue sem checar.
const within=(p,ms,v)=>Promise.race([p,new Promise(ok=>setTimeout(()=>ok(v),ms))]);
async function dupCands(d){const out=[],isb=validIsbn13(d.isbn);
  try{const g=await getDoc(doc(db,'catalog',editionKey({title:d.title,author:d.author,isbn13:isb,pub:d.pub,year:d.pyear,ed:d.ed})));if(g.exists())out.push(catRes(g));
    out.push(...await catSearch(d.title,''))}catch(e){console.error(e)}return out}
// Sugestões de duplicata: usar o registro existente ou cadastrar como outra edição
const dupHTML=d=>`<div class="card" style="margin-top:18px;background:var(--soft);box-shadow:none"><div class="bt">${tr('Este livro pode já estar no catálogo')}</div><p class="ba" style="margin:4px 0 10px">${tr('Se for a mesma edição, toque nela para usar o registro que já existe.')}</p>
  ${d.dups.map((r,i)=>`<button class="row" data-a="dupuse" data-i="${i}">${safeU(r.cover)?`<img src="${safeU(r.cover)}" alt="" referrerpolicy="no-referrer" class="th">`:'<span style="width:34px"></span>'}<div class="m"><div class="bt">${esc(r.title)}</div><div class="ba">${esc(r.author)}${r.otherEdition?' · '+tr('outra edição'):''}</div>${resMeta({...r,src:r.isbn?'ISBN '+r.isbn:''})}</div></button>`).join('')}
  <button class="btn" data-a="dupnew">${tr('Não, cadastrar como outra edição')}</button></div>`;
async function addBook(){const d=draft;if(!d||!canAdd(d))return;
  if(!d.cid&&!d.dupOk&&user){d.busy=true;renderSheet();const ex=await within(dupCands(d),4000,[]);d.busy=false;if(draft!==d||sheet!=='new')return;
    const{exact,similar}=checkDuplicates({title:d.title,author:d.author,isbn:d.isbn,pub:d.pub,year:d.pyear,ed:d.ed},ex);
    if(exact)Object.assign(d,{cid:exact.cid,cv:exact.v,dupRec:exact,dupMsg:1});else if(similar.length){d.dups=similar;renderSheet();return}}
  commitAdd()}
// "Corrigir dados" de um livro do catálogo que a pessoa não tem: salva a correção no catálogo sem adicionar à biblioteca.
// Só vai o que a pessoa mudou no formulário (draft.orig = como estava ao abrir); proposeCat grava direto (dona/admin) ou manda sugestão.
function fixFields(d){const r={title:String(d.title||'').trim(),author:String(d.author||'').trim(),pages:Math.max(0,Math.round(+d.pages)||0),cover:d.cover||'',...cleanDetails(d)};const g=cleanGenres(d.gen);r.gen=g.length?g:'';return r}
function fixCat(){const d=draft;if(!d||!d.cid||!d.orig||!d.title.trim()||!(+d.pages>0))return;const now=fixFields(d),ch={};
  for(const[f,v]of Object.entries(realChanges(d.orig,now)))ch[f]=f==='gen'?(v||[]):v;
  if(!Object.keys(ch).length){msg(tr('Nada mudou.'));return}
  if(ch.author==='')ch.author=tr('Autor desconhecido');if(ch.cover){const g=draftBigOf(d);if(g)Object.assign(ch,g)}
  proposeCat({cid:d.cid},ch);sheet=null;draft=null;render()}
function commitAdd(){const id=newId(),pg=+draft.pages;const nb={id,title:draft.title.trim(),author:draft.author.trim()||tr('Autor desconhecido'),pages:pg,cover:draft.cover,fmts:draft.fmts,status:draft.status,page:0,lent:false,year:0,reads:draft.status==='reading'?[{s:today(),f:''}]:[],rating:0,fav:false,prev:0,...cleanDetails(draft),isbn:validIsbn13(draft.isbn)||''};{const g=cleanGenres(draft.gen);if(g.length)nb.gen=g}{const g=draftBigOf(draft);if(g)Object.assign(nb,g)}if(draft.cid){nb.cid=draft.cid;nb.cv=draft.cv}if(draft.dupRec)for(const f of CF)if(!nb[f]&&draft.dupRec[f])nb[f]=f==='cover'?safeU(draft.dupRec[f]):draft.dupRec[f];if(draft.status==='read'){const y=draft.fy??CY;nb.page=pg;nb.year=y;if(y===CY)nb.reads=[{s:'',f:today()}];else if(y)nb.reads=[{s:'',f:String(y)}];else{nb.prev=1;nb.year=0}}S.books.unshift(nb);for(const L of S.lists)if((draft.lists||[]).includes(L.id)&&!hasBook(L,nb.id))toggleBook(L,nb.id);save();if(!nb.cid)linkCat(nb,draft.isbn||'',{desc:draft.desc,src:draft.src0,imp:draft.imp});sheet=null;if(!draft.fromFriend&&!draft.inList){tab='lib';lf={fm:[],au:[],lent:false};libQ=''}render();if((draft.fromFriend||draft.inList)&&!draft.dupMsg)msg(tr(draft.inList?'Adicionado à lista e à sua biblioteca.':'Adicionado à sua biblioteca.'),1);else if(draft.dupMsg)msg(tr('Este livro já estava no catálogo Xilo: o seu foi ligado a ele.'),1);else if(String(draft.isbn||'').trim()&&!nb.isbn)msg(tr('ISBN inválido: o livro foi salvo sem ISBN.'))}
// Escolher um resultado: preenche o formulário para revisar e completar (a confirmação acontece em "Adicionar").
// Resultado externo traz a edição completa (r.edition), as fontes e o retrato para guardar como importação.
function pickRes(r){const e=r.edition,s0=e?((e.from&&e.from.title)||e.source):null;
  Object.assign(draft,{title:e?e.title:r.title,author:r.author,pages:r.pages||'',cover:r.cover||'',res:undefined,q:'',cid:r.cid||'',cv:r.v||0,isbn:r.isbn||(e&&e.isbn13)||'',
    gen:e?[]:[...(r.gen||[])],sub:e?e.subtitle:r.sub||'',pub:e?e.publisher:r.pub||'',pyear:(e?e.year:r.pyear)||'',lang:e?e.language:r.lang||'',ed:r.ed||'',desc:e?e.description:'',
    src0:s0&&s0.p?{p:s0.p,k:s0.kind||'',id:s0.id||''}:null,imp:e?importSnapshot(e):null,srcLabel:r.src||'',dups:null,dupOk:false,dupRec:null,full:false,bigSrc:r.bigSrc||'',bigFp:r.bigFp||''});
  secOpen.det=!!e;if(r.cover&&!r.cover.startsWith('data:')&&!GCOVER.test(r.cover)){const d=draft;cacheCover(r.cover).then(u=>{if(draft===d&&d.cover===r.cover){d.cover=u;draftBig(d,r.cover,u);if(d.orig&&d.orig.cover===r.cover)d.orig.cover=u}})}}
// Edição: a descrição vem do catálogo
function loadDesc(b){if(!b.cid)return;getDoc(doc(db,'catalog',b.cid)).then(g=>{if(draft&&draft.editId===b.id&&draft.desc==null){draft.desc=draft.desc0=(g.exists()&&g.data().desc)||'';if(sheet==='edit')renderSheet()}}).catch(console.error)}
// Link que não abriu como imagem: se não termina em extensão de imagem, provavelmente é a página (da Amazon, por exemplo)
const pageLink=u=>/\.(jpe?g|png|webp|gif|avif)([?#]|$)/i.test(u)?tr('Não consegui abrir essa imagem.'):tr('Esse link é de uma página, não de uma imagem. Toque e segure na capa (no computador, botão direito) e copie o endereço da imagem.');
// Capa por link: confere se a imagem abre e guarda uma cópia pequena quando o site permite (senão fica o link)
function coverFromUrl(u){u=(u||'').trim();if(!u)return;if(!/^https?:\/\//i.test(u)||!safeU(u)){msg(tr('Cole um link que comece com http:// ou https://.'));return}
  const d=draft,im=new Image();im.referrerPolicy='no-referrer';im.onerror=()=>msg(pageLink(u));
  im.onload=async()=>{if(draft!==d)return;d.cover=u;renderSheet();const c=GCOVER.test(u)?u:await cacheCover(u);if(draft===d&&d.cover===u){d.cover=c;draftBig(d,u,c)}};im.src=u}
function resize(file,cb){const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const w=200,h=Math.round(im.height*w/im.width),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);cb(c.toDataURL('image/jpeg',.7))};im.src=r.result};r.readAsDataURL(file)}
// Ícones clicáveis dentro de uma linha-botão (span role=button): Enter e espaço também ativam
document.addEventListener('keydown',e=>{const t=e.target;if((e.key==='Enter'||e.key===' ')&&t.matches&&t.matches('span[role=button][data-a]')){e.preventDefault();e.stopPropagation();t.click()}});
// Arrastar a janela para baixo fecha, como tocar fora dela (o clique no fundo .sh passa pelo mesmo caminho)
enableSheetDrag(document,sh=>sh.click());
// Esc fecha a janela aberta (no computador não há arrastar)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented){const g=document.querySelector('#sheet .grab');if(g){e.preventDefault();g.click()}}});
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-a]');if(!t)return;const a=t.dataset.a,v=t.dataset.v;
  if((a==='close'||a==='close2')&&delBusy)return;
  if(a==='close'){if(e.target!==t)return;sheet=null;arm=null}
  else if(a==='close2'){sheet=null;arm=null}
  else if(['file','impfile','goal','ygoal','ls','note','rd','sp','sd','lendto','ps','lauq','pbio','pnet','rtext','pnm','ncurl'].includes(a))return;
  else if(e.target.tagName==='INPUT')return;
  else if(a==='login'){login();return}
  else if(a==='logout'){lg={mode:'',email:'',name:'',err:''};(pushOn()?disablePush().catch(e=>console.warn('[push]',e)):Promise.resolve()).then(()=>signOut(auth));return}
  else if(a==='lgmode'){lg.mode=v||'';lg.err=''}
  else if(a==='lgchk'){verifyCheck();return}
  else if(a==='lgsend'){if(auth.currentUser)sendEmailVerification(auth.currentUser).then(()=>msg(tr('E-mail reenviado.'),1)).catch(e=>msg(tr(authMsg(e.code))));return}
  else if(a==='export'){exportMine();return}
  else if(a==='impopen'){openImport(sheet==='settings'?'settings':null)}
  else if(a==='impls'){if(imp)imp.lists=!imp.lists}
  else if(a==='impre'){if(imp)Object.assign(imp,{step:'help',plan:null,err:''})}
  else if(a==='impgo'){impGo();return}
  else if(a==='impok'){sheet=null;imp=null;tab='lib';lf={fm:[],au:[],lent:false};libQ=''}
  else if(a==='delacct'){dconf='';delStep='';sheet='delacct';arm=null}
  else if(a==='delgo'){deleteAccount();return}
  else if(a==='scan'){startScan();return}
  else if(a==='scanclose'){stopScan();return}
  else if(a==='more'){moreExt();return}
  else if(a==='ncvopen'){openNoCover(sheet==='admin'?'admin':'');return}
  else if(a==='admopen'){openAdmin();return}
  else if(a==='admgo'){admGo(v);return}
  else if(a==='admback'){if(adm){adm.arm=null;if(adm.view==='rec'){adm.view=adm.recFrom||'home';adm.rec=null}else adm.view='home'}}
  else if(a==='admload'){admLoad();return}
  else if(a==='admpm'){if(adm)adm.pmode=v}
  else if(a==='admrec'){admRec(t.dataset.id);return}
  else if(a==='admsave'){admSave();return}
  else if(a==='admdel'){admDel();return}
  else if(a==='admcov'){admCover();return}
  else if(a==='admres'){admResolve(t.dataset.id);return}
  else if(a==='admlink'){admLink();return}
  else if(a==='ncvauto'){ncvAuto();return}
  else if(a==='ncvlink'){ncvLink();return}
  else if(a==='kwall'){kwFill().then(n=>msg(tr('Busca do catálogo atualizada: {n} livros.',{n}),1)).catch(fail);return}
  else if(a==='tab'){tab=v;fview=null;lview=null;if(v==='friends')loadSocial()}
  else if(a==='myqr'){showQR();return}
  else if(a==='capp'){approveEdit(v);return}
  else if(a==='crej'){rejectEdit(v);return}
  else if(a==='share'){shareInvite();return}
  else if(a==='bshare'){const x=byId(sheet);if(canStory())openStory(x);else shareBook(x);return}
  else if(a==='ststyle'){if(story&&ST.STYLES.includes(v)){story.style=v;try{localStorage.setItem('xiloStory',v)}catch(x){}renderSheet();storyURL()}return}
  else if(a==='stshare'){storyShare();return}
  else if(a==='stlink'){shareBook(story&&byId(story.bid));return}
  else if(a==='stback'){const id=story&&story.bid;closeStory();sheet=id&&byId(id)?id:null;render();return}
  else if(a==='cshare'){const st=v==='lpcat'?lpcat:lcat;shareBook(st.res&&st.res[+t.dataset.i]);return}
  else if(a==='scanqr'){startScan('qr');return}
  else if(a==='freq'){sendReq(t.dataset.uid);return}
  else if(a==='notif'){openNotif()}
  else if(a==='push'){togglePush();return}
  else if(a==='nfopen'){sheet=null;tab='friends';lview=null;openFriend(t.dataset.uid);return}
  else if(a==='facc'){acceptReq(t.dataset.uid);return}
  else if(a==='fdec'){dropReq(t.dataset.id,1);return}
  else if(a==='fcan'){dropReq(t.dataset.id,0);return}
  else if(a==='fopen'){openFriend(t.dataset.uid);return}
  else if(a==='iopen'){openIncoming(t.dataset.uid);return}
  else if(a==='blk'){if(arm==='bl'){blockUser(t.dataset.uid);return}arm='bl'}
  else if(a==='unblk'){unblockUser(t.dataset.uid);return}
  else if(a==='rep'){if(t.dataset.k==='book'){const b=byId(sheet);if(b&&b.cid)openReport('book',b.cid,b.title)}else if(fview)openReport('user',fview.uid,fview.name);return}
  else if(a==='rreason'){if(rep)rep.reason=v}
  else if(a==='rsend'){sendReport();return}
  else if(a==='rcancel'){if(rep){const bk=rep.back;rep=null;sheet=typeof bk==='number'&&byId(bk)?bk:null}}
  else if(a==='popen'){openPending(t.dataset.uid);return}
  else if(a==='pedit'){editProfile();return}
  else if(a==='settings'){sheet='settings';arm=null}
  else if(a==='blist'){sheet='blocked'}
  else if(a==='pcancel'){sheet=pdraft&&pdraft.back||null;pdraft=null}
  else if(a==='psave'){saveProfile();return}
  else if(a==='phrm'){removePhoto();return}
  else if(a==='fback'){fview=null;arm=null}
  else if(a==='flist'){if(fview){fview.list=v;scrollTo(0,0)}}
  else if(a==='flback'){if(fview)fview.list=null}
  else if(a==='fbook'){if(fromFriend(+t.dataset.id))return}
  else if(a==='unf'){if(arm==='uf'){arm=null;unfriend(t.dataset.uid);return}arm='uf'}
  else if(a==='libst'){libSt=v||'';try{localStorage.setItem('xiloSt',libSt)}catch(e){}}
  else if(a==='lfilt'){lauQ='';sheet='lfilt'}
  else if(a==='lsortby'){libSort=v;try{localStorage.setItem('xiloSort',v)}catch(e){}}
  else if(a==='lffm')lf={...lf,fm:lf.fm.includes(v)?lf.fm.filter(x=>x!==v):[...lf.fm,v]};
  else if(a==='lfclear')lf={fm:[],au:[],lent:false};
  else if(a==='lfx'){const key=t.dataset.k;lf=key==='lent'?{...lf,lent:false}:{...lf,[key]:lf[key].filter(x=>x!==v)}}
  else if(a==='yall')yAll=!yAll;
  else if(a==='syear')syear=+v;
  else if(a==='sess'){sheet='sess';arm=null}
  else if(a==='sdel'){const id=t.dataset.id;if(arm===id){S.sessions=S.sessions.filter(x=>x.id!==id);arm=null;save()}else arm=id}
  else if(a==='open'){sheet=+t.dataset.id;if(sheet!==secBook){secOpen={};secBook=sheet}arm=null;lendOther=null;logDay=0;pgDraft=null}
  else if(a==='edit'){const b=byId(sheet);if(!b)return;draft={editId:b.id,title:b.title,author:b.author,pages:String(b.pages),cover:b.cover||'',sub:b.sub||'',pub:b.pub||'',pyear:b.pyear||'',lang:b.lang||'',ed:b.ed||'',gen:[...(b.gen||[])],isbn:b.isbn||'',desc:null};secOpen.det=false;loadDesc(b);if(b.cid&&about[b.cid]===undefined)loadAbout(b.cid);sheet='edit';arm=null}
  else if(a==='ecv')draft.cover='';
  else if(a==='ecancel')sheet=draft.editId;
  else if(a==='esave'){const b=byId(draft.editId);if(!b)return;const pg=Math.max(1,Math.round(+draft.pages)||b.pages);
    const raw=b.isbn?'':String(draft.isbn||'').trim(),ni=raw?validIsbn13(raw):'';if(raw&&!ni){msg(tr('Confira o ISBN: ele não é válido.'));return}
    const old=Object.fromEntries(CF.map(k=>[k,b[k]]));Object.assign(b,{title:draft.title.trim()||b.title,author:draft.author.trim()||tr('Autor desconhecido'),pages:pg,cover:draft.cover,...cleanDetails(draft),...draftBigOf(draft)});{const g=cleanGenres(draft.gen);if(g.length)b.gen=g;else delete b.gen}const ch=realChanges(old,Object.fromEntries(CF.map(k=>[k,b[k]])));
    if(draft.desc!=null&&cleanDesc(draft.desc)!==cleanDesc(draft.desc0))ch.desc=cleanDesc(draft.desc);if(!ni&&b.cid&&Object.keys(ch).length)proposeCat(b,ch);
    if(b.page>pg||b.status==='read')b.page=pg;save();if(ni)addIsbn(b,ni,ch);
    if(b.lentTo&&b.lentTo.uid)setDoc(loanRef(b),{title:b.title,author:b.author,cover:b.cover||''},{merge:true}).catch(fail);
    sheet=b.id;buzz(12)}
  else if(a==='plan'){const b=byId(sheet);if(!b)return;if(planY(b)===+v)delete b.plan;else b.plan=+v;save()}
  else if(a==='lday'){logDay=+v}
  else if(a==='qlog'){qlogId=+t.dataset.id;sheet='qlog';logDay=0;pgDraft=null;arm=null}
  else if(a==='qadd'){const b=byId(qlogId),i=$('#pg');if(b)pgDraft=String(clampPg(b,(Math.round(+(i?i.value:b.page))||0)+(+v)))}
  else if(a==='qsave'){const b=byId(qlogId),i=$('#pg');if(b){logPage(b,Math.round(+(i?i.value:b.page))||0);save()}sheet=null}
  else if(a==='qfin'){const b=byId(qlogId);if(b){const s0=snapGoals(b);setStatus(b,'read',1);buzz(12);celebrate(b,s0);save()}sheet=null;logDay=0;pgDraft=null}
  else if(a==='goalopen'){sheet='goal'}
  else if(a==='goalset'){S.goal=+v;save()}
  else if(a==='golib'){tab='lib';libSt=v;try{localStorage.setItem('xiloSt',libSt)}catch(e){}}
  else if(a==='dg'){if(!draft)return;const l=draft.gen||[];if(l.includes(v))draft.gen=l.filter(x=>x!==v);else if(l.length>=MAX_GENRES){msg(tr('Escolha até {n} gêneros.',{n:MAX_GENRES}));return}else draft.gen=[...l,v];renderSheet();return}
  else if(a==='lopen'){lview=v;arm=null;scrollTo(0,0)}
  else if(a==='lback'){lview=null;arm=null}
  else if(a==='lnew'){lform={name:'',priv:false,ret:sheet};sheet='lname';arm=null}
  else if(a==='lren'){const L=S.lists.find(x=>x.id===lview);if(!L)return;lform={id:L.id,name:L.name,priv:L.priv,ret:null};sheet='lname';arm=null}
  else if(a==='lpv'){lform.name=$('#lnm').value;lform.priv=v==='1'}
  else if(a==='lcancel'){sheet=lform?lform.ret:null;lform=null}
  else if(a==='lsave'){const n=cleanName($('#lnm').value);if(!n){$('#lnm').focus();return}const f=lform;
    if(f.id){const L=S.lists.find(x=>x.id===f.id);if(L){L.name=n;L.priv=f.priv}}
    else{const L={id:newListId(),name:n,priv:f.priv,at:Date.now(),books:[]};S.lists.push(L);
      if(typeof f.ret==='number'&&byId(f.ret))L.books=[f.ret];else if(f.ret==='new'&&draft)draft.lists=[...(draft.lists||[]),L.id];else lview=L.id}
    save();sheet=f.ret;lform=null;buzz(10)}
  else if(a==='ldel'){if(arm==='ld'){S.lists=S.lists.filter(x=>x.id!==lview);lview=null;arm=null;sheet=null;lform=null;save()}else arm='ld'}
  else if(a==='lvmode'){lvMode=v==='l'?'l':'g';try{localStorage.setItem('xiloLv',lvMode)}catch(e){}}
  else if(a==='lpick'){lpq='';catTyped(lpcat,'');sheet='lpick'}
  else if(a==='lpt'){const L=S.lists.find(x=>x.id===lview);if(!L)return;toggleBook(L,+t.dataset.id);save()}
  else if(a==='lpcat'){const r=lpcat.res&&lpcat.res[+t.dataset.i];if(!r)return;draft={title:'',author:'',pages:'',cover:'',fmts:['p'],status:'',lists:[lview],inList:true};pickRes(r);sheet='new';arm=null}
  else if(a==='dl'){const l=draft.lists||[];draft.lists=l.includes(v)?l.filter(x=>x!==v):[...l,v]}
  else if(a==='sec'){secOpen[v]=!secOpen[v];renderSheet();return}
  else if(a==='pick'){const r=draft.res[+t.dataset.i],own=r&&r.cid&&S.books.find(b=>b.cid===r.cid);if(own){sheet=own.id;arm=null;lendOther=null;logDay=0;pgDraft=null;msg(tr('Este livro já está na sua biblioteca.'))}else if(r)pickRes(r)}
  else if(a==='lcat'){const r=lcat.res&&lcat.res[+t.dataset.i];if(!r)return;draft={title:'',author:'',pages:'',cover:'',fmts:['p'],status:''};pickRes(r);sheet='new';arm=null}
  else if(a==='lext'){draft={title:'',author:'',pages:'',cover:'',fmts:['p'],status:''};secOpen.det=false;sheet='new';arm=null;render();search(libQ.trim());return}
  else if(a==='dfull'){draft.full=true;draft.orig=fixFields(draft);renderSheet();return}
  else if(a==='dfix'){fixCat();return}
  else if(a==='dclear'){const d=draft;draft={title:'',author:'',pages:'',cover:'',fmts:d.fmts,status:d.status,lists:d.lists};secOpen.det=false}
  else if(a==='new'){draft={title:'',author:'',pages:'',cover:'',fmts:['p'],status:''};secOpen.det=false;sheet='new'}
  else if(a==='df')draft.fmts=v==='x'?[]:draft.fmts.includes(v)?draft.fmts.filter(x=>x!==v):[...draft.fmts,v];
  else if(a==='ds')draft.status=v;
  else if(a==='dfy'){draft.fy=+v}
  else if(a==='add'){addBook();return}
  else if(a==='dupuse'){const r=draft.dups[+t.dataset.i];Object.assign(draft,{cid:r.cid,cv:r.v,dupRec:r,dups:null});commitAdd();return}
  else if(a==='dupnew'){Object.assign(draft,{dups:null,dupOk:true});commitAdd();return}
  else{const b=byId(sheet);if(!b)return;
    if(a==='st'){const s0=snapGoals(b);setStatus(b,v);arm=null;buzz(12);celebrate(b,s0)}
    else if(a==='rate'){b.rating=b.rating===+v?0:+v;if(b.rating)popUI='r'+v;buzz(10)}
    else if(a==='fav'){b.fav=!b.fav;if(b.fav)popUI='fav';buzz(10)}
    else if(a==='lmem'){const L=S.lists.find(x=>x.id===v);if(L)toggleBook(L,b.id)}
    else if(a==='rc')b.prev=Math.max(0,(b.prev||0)+(v==='+'?1:-1));
    else if(a==='log')logPage(b,+$('#pg').value||0);
    else if(a==='bf')b.fmts=v==='x'?[]:b.fmts.includes(v)?b.fmts.filter(x=>x!==v):[...b.fmts,v];
    else if(a==='ret')giveBack(b);
    else if(a==='lendo'){const n=($('#lname').value||'').trim();if(!n)return;lendTo(b,{name:n})}
    else if(a==='del'){if(arm===b.id){if(b.lent)giveBack(b);delete S.notes[b.id];S.books=S.books.filter(x=>x!==b);dropBook(S.lists,b.id);S.sessions=S.sessions.filter(x=>x.b!==b.id);sheet=null;arm=null}else arm=b.id}
    save()}
  render()});
document.addEventListener('input',e=>{const ia=e.target.dataset.a;if(ia==='q'){search(e.target.value);return}
  if(ia==='lge'){lg.email=e.target.value;return}
  if(ia==='lgn'){lg.name=e.target.value;return}
  if(ia==='dconf'){dconf=e.target.value;const g=$('[data-a="delgo"]');if(g)g.disabled=delBusy||!confirmOk(dconf);return}
  if(ia==='lpq'){lpq=e.target.value;lpCatSearch();const r=$('#lpr');if(r)r.innerHTML=lpRows();return}
  if(ia==='ls'){libQ=e.target.value;libCatSearch();const g=$('#lg');if(g)g.innerHTML=libGrid();const st=$('#lst');if(st)st.innerHTML=libStatusHTML();return}
  if(ia==='lauq'){lauQ=e.target.value;const r=$('#lau');if(r)r.innerHTML=authorRows();return}
  if(ia==='note'){const b=byId(sheet);if(b)S.notes[b.id]=e.target.value;return}
  if(ia==='ps'){searchPeople(e.target.value);return}
  if(adm&&ia==='admpq'){adm.pq=e.target.value;admType(ia);return}
  if(adm&&ia==='admbq'){adm.bq=e.target.value;admType(ia);return}
  if(adm&&ia==='admcq'){adm.cq=e.target.value;admSearch(adm.cq);return}
  if(adm&&ia==='admf'&&adm.rec){adm.rec.form[e.target.dataset.k]=e.target.value;return}
  if(ia==='rtext'&&rep){rep.text=e.target.value;const ok=!!reportDoc({by:user.uid,kind:rep.kind,target:rep.target,reason:rep.reason,text:rep.text}),sb=$('[data-a=rsend]');if(sb)sb.disabled=!ok||rep.busy;return}
  if(ia==='pnm'&&pdraft){pdraft.name=e.target.value;return}
  if(ia==='pbio'&&pdraft){pdraft.bio=e.target.value;const c=$('#pbioc');if(c)c.textContent=e.target.value.length+'/'+BIO_MAX;return}
  if(ia==='pnet'&&pdraft){pdraft.links[e.target.dataset.k]=e.target.value;return}
  if(e.target.id==='pg'){pgDraft=e.target.value;if(sheet==='qlog'){const b=byId(qlogId),q=$('#qd');if(b&&q)q.textContent=qdText(b,clampPg(b,Math.round(+pgDraft)||0))}return}
  const f=e.target.dataset.f;if(!f)return;draft[f]=e.target.value;for(const bt of document.querySelectorAll('[data-a="add"],[data-a="esave"],[data-a="dfix"]'))bt.disabled=bt.dataset.a==='add'?!canAdd(draft):!(draft.title.trim()&&+draft.pages>0)});
document.addEventListener('change',e=>{const t=e.target;
  // Caixas da janela de filtros da Biblioteca (o clique em campos não passa pelo handler de cliques)
  if(t.dataset.a==='lfau'){const v=t.dataset.v;lf={...lf,au:t.checked?[...lf.au.filter(x=>x!==v),v]:lf.au.filter(x=>x!==v)};render();return}
  if(t.dataset.a==='lflent'){lf={...lf,lent:t.checked};render();return}
  if(t.dataset.a==='curl'){coverFromUrl(t.value);return}
  if(t.dataset.a==='ncurl'){ncvPaste(t.dataset.id,t.value);return}
  if(t.dataset.a==='impfile'){const f=t.files[0];t.value='';impFile(f);return}
  if(t.dataset.a==='phfile'){const f=t.files[0];t.value='';pickPhoto(f);return}
  if(t.dataset.a==='file'&&t.files[0])resize(t.files[0],u=>{draft.cover=u;render()});

  if(t.dataset.a==='note'){const b=byId(sheet);if(b){S.notes[b.id]=t.value;save()}}
  if(t.dataset.a==='lendto'){const b=byId(sheet);if(!b)return;if(t.value==='_o'){lendOther=b.id;render();return}const f=S.friends.find(x=>x.uid===t.value);if(f){lendTo(b,{uid:f.uid,name:f.name});render()}}
  if(t.dataset.a==='sp'||t.dataset.a==='sd'){const x=S.sessions.find(z=>z.id===t.dataset.id);if(!x)return;
    if(t.dataset.a==='sp'){x.p=Math.max(0,Math.round(+t.value)||0);if(!x.p)S.sessions=S.sessions.filter(z=>z!==x)}else if(t.value)x.d=t.value;save();render()}
  if(t.dataset.a==='ygoal'){S.yg={...S.yg,[+t.dataset.y]:Math.max(0,Math.round(+t.value)||0)};save();render()}
  if(t.dataset.a==='rd'){const b=byId(sheet),r=b&&b.reads[+t.dataset.i],k=t.dataset.k;if(!r)return;
    if(!(k==='f'&&!t.value)){r[k]=t.value;if(k==='f'&&b.status==='read'&&r===b.reads[b.reads.length-1])b.year=ry(r);save()}render()}
  if(t.dataset.a==='goal'){S.goal=Math.max(10,+t.value||350);save();render()}});
// ---------- Amigos ----------
// profiles/{uid}: nome, foto e hash do e-mail (para busca exata sem expor e-mails)
const sha=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const pdata=name=>({name,nameLower:nz(name),nw:nz(name).split(' ').filter(Boolean)});
async function ensureProfile(){const r=doc(db,'profiles',user.uid),g=await getDoc(r),eh=await sha((user.email||'').trim().toLowerCase());
  const cur=g.exists()?g.data():null,name=(cur&&cur.name)||user.displayName||(user.email||'').split('@')[0]||'Leitor';
  // A foto é do app (Storage); só um perfil novo começa com a do Google, que logo vira cópia (adoptGooglePhoto)
  const photo=cur&&typeof cur.photo==='string'?cleanPhoto(cur.photo):cleanPhoto(user.photoURL);
  me={uid:user.uid,photo,eh,...pdata(name)};keepPhoto(photo);
  if(!cur||cur.photo!==me.photo||cur.eh!==eh||cur.uid!==user.uid)await setDoc(r,me,{merge:true});
  if(isGooglePhoto(me.photo))adoptGooglePhoto(me.photo);
  me.bio=normBio(cur&&cur.bio);
  try{const g2=await getDoc(linksRef(user.uid));myLinks=cleanLinks(g2.exists()?g2.data():{})}catch(e){console.error(e);myLinks={}}}
// Redes do perfil: users/{uid}/shared/links, que só amigos leem (a bio fica no perfil público)
const linksRef=uid=>doc(db,'users',uid,'shared','links');let myLinks={},pdraft=null;
const netName=n=>n.name||tr('Outro link');
// Fileira de ícones (opção A): só as redes preenchidas e válidas; o nome da rede fica no aria-label e no title
function netsHTML(L){const h=NETS.map(n=>[n,linkHref(n.k,L&&L[n.k])]).filter(x=>x[1]);if(!h.length)return'';
  return`<div class="nets">${h.map(([n,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(netName(n))}" title="${esc(netName(n))}">${netIcon(n)}</a>`).join('')}</div>`}
const bioHTML=b=>b?`<p class="bio">${esc(b)}</p>`:'';
// ---------- Foto de perfil (Storage: avatars/{uid}/foto.jpg) ----------
let stgMod=null,photoBusy=false;
const stg=async()=>{if(!stgMod){const m=await import("https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js");stgMod={m,s:m.getStorage(app)};if(EMU)m.connectStorageEmulator(stgMod.s,'127.0.0.1',9199)}return stgMod};
/** Recorta quadrada e reduz para 512 px em JPEG (também tira os dados de localização da câmera). */
async function squareJpeg(blob){const bmp=await createImageBitmap(blob),s=Math.min(bmp.width,bmp.height),c=document.createElement('canvas');
  c.width=c.height=Math.min(512,s);c.getContext('2d').drawImage(bmp,(bmp.width-s)/2,(bmp.height-s)/2,s,s,0,0,c.width,c.height);if(bmp.close)bmp.close();
  return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('toBlob')),'image/jpeg',.85))}
// ready: já vem recortada do ajuste (JPEG quadrado); senão recorta pelo centro (cópia da foto do Google)
async function putAvatar(blob,ready){const{m,s}=await stg(),r=m.ref(s,avatarPath(user.uid));
  await m.uploadBytes(r,ready?blob:await squareJpeg(blob),{contentType:'image/jpeg',cacheControl:'public, max-age=31536000'});return withVersion(await m.getDownloadURL(r),Date.now())}
async function setPhoto(photo){await setDoc(doc(db,'profiles',user.uid),{photo},{merge:true});if(me)me.photo=photo;keepPhoto(photo)}
async function dropAvatar(uid){try{const{m,s}=await stg();await m.deleteObject(m.ref(s,avatarPath(uid)))}catch(e){if(!e||e.code!=='storage/object-not-found')console.warn('[foto]',e)}}
/** Foto ainda do Google: guarda uma cópia no Storage e passa a usar a cópia. Se a do Google não abrir, tenta no próximo acesso. */
async function adoptGooglePhoto(url){if(photoBusy)return;photoBusy=true;try{
    const r=await fetch(googlePhotoLarge(url),{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw new Error('HTTP '+r.status);
    const b=await r.blob();if(!/^image\//.test(b.type))throw new Error('não é imagem');
    if(!me||me.photo!==url)return;const photo=await putAvatar(b);if(me&&me.photo===url){await setPhoto(photo);render()}}
  catch(e){console.warn('[foto do Google]',e)}finally{photoBusy=false}}
async function pickPhoto(f){if(!user||!f)return;if(!/^image\//.test(f.type)){msg(tr('Escolha uma imagem.'));return}
  if(!navigator.onLine){msg(tr('Para trocar a foto, precisa de internet.'));return}
  if(photoBusy)return;
  // Ajustar: a pessoa posiciona e dá zoom na foto dentro do círculo
  let cut;try{cut=await openCropper(f,{labels:{title:tr('Ajustar foto'),hint:tr('Arraste para posicionar. Use o zoom para aproximar.'),zoom:tr('Zoom'),cancel:tr('Cancelar'),use:tr('Usar foto'),frame:tr('Foto: use as setas para mover e + ou - para o zoom')}})}
  catch(e){msg(tr('Não deu para abrir essa imagem. Tente uma foto em JPG ou PNG.'));return}
  if(!cut)return;
  photoBusy=true;msg(tr('Enviando foto…'),1);
  try{await setPhoto(await putAvatar(cut,true));msg(tr('Foto atualizada.'),1)}
  catch(e){console.error('[foto]',e);msg(e&&e.name==='InvalidStateError'||String(e&&e.message).includes('decode')?tr('Não deu para abrir essa imagem. Tente uma foto em JPG ou PNG.'):tr('Não foi possível enviar. Verifique a conexão.'))}
  finally{photoBusy=false;render()}}
async function removePhoto(){if(!user||photoBusy)return;photoBusy=true;try{await setPhoto('');await dropAvatar(user.uid);msg(tr('Foto removida.'),1)}catch(e){fail(e)}finally{photoBusy=false;render()}}
function editProfile(){pdraft={name:me&&me.name||'',bio:me&&me.bio||'',links:{...myLinks},back:sheet==='settings'?'settings':null};sheet='prof';render()}
async function saveProfile(){if(!pdraft||!user)return;const L={},bad=[];
  for(const n of NETS){const v=normLink(n.k,pdraft.links[n.k]);if(v===null)bad.push(netName(n));else if(v)L[n.k]=v}
  if(bad.length){msg(tr('Confira: {n}',{n:bad.join(', ')}));return}
  const bio=normBio(pdraft.bio),name=String(pdraft.name||'').trim().slice(0,60);if(!name){msg(tr('Digite seu nome.'));return}
  const pd={bio,...(name!==me.name?pdata(name):{})};
  try{await Promise.all([setDoc(doc(db,'profiles',user.uid),pd,{merge:true}),setDoc(linksRef(user.uid),L)]);Object.assign(me,pd);myLinks=L;pdraft=null;sheet=null;msg(tr('Perfil salvo.'),1);render()}catch(e){fail(e)}}
// Foto por cima da inicial: se a foto falhar (link expirado), ela some e fica a inicial, sem ícone de imagem quebrada.
// O "some" é um ouvinte só, no documento (a CSP não deixa atributos onerror no HTML).
const av=(p,n,sz=44)=>`<span class="av" style="width:${sz}px;height:${sz}px;background:${ph(n||'?').bg}">${esc((n||'?')[0].toUpperCase())}${p?`<img src="${esc(p)}" alt="" referrerpolicy="no-referrer">`:''}</span>`;
document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.parentElement&&t.parentElement.classList.contains('av'))t.remove()},true);
const inviteURL=()=>location.origin+location.pathname+'?add='+user.uid;
const fail=e=>{console.error(e);msg(tr('Não foi possível concluir. Tente de novo.'))};
// Notificações sem servidor (enquanto o app está aberto): pedidos de amizade, pedidos aceitos, empréstimos para mim
// e correções do catálogo. Pedidos pendentes contam sempre; o resto conta até eu abrir o sino (users/{uid}/prefs/notif).
// nseen = quando o sino foi aberto pela última vez; null = ainda não se sabe (os eventos só contam depois de saber,
// senão o contador pisca ao abrir o app). Fica também no aparelho (xiloSeen_uid) para já valer no próximo carregamento.
let nseen=null,nOpenSeen=0,accs=[],nUnsub=[];
// Uma escuta do Firestore que dá erro para de vez. Em erros passageiros (sem rede, token sendo renovado) ela tenta de novo, cada vez mais espaçado.
const RETRY_MS=[1000,3000,8000,20000,60000],RETRY_CODES=new Set(['permission-denied','unavailable','unauthenticated','deadline-exceeded','internal','resource-exhausted']);
const tsOf=a=>typeof a==='number'?a:Date.parse(String(a||'')+'T12:00:00')||0;
const fdt=t=>t?new Date(t).toLocaleDateString(LG,{day:'numeric',month:'short'}):'';
function notifs(){const ev=[...accs.map(f=>({k:'acc',t:tsOf(f.at),f})),...social.loans.map(l=>({k:'loan',t:l.ts||tsOf(l.at),l}))];
  if(cedits.length)ev.push({k:'edit',t:Math.max(0,...cedits.map(e=>tsOf(e.at))),n:cedits.length});
  return{req:notBlocked(social.inc,blocked,'from').sort((a,b)=>b.at-a.at),ev:ev.sort((a,b)=>b.t-a.t).slice(0,30)}}
const nCount=()=>{const n=notifs();return n.req.length+(nseen==null?0:n.ev.filter(x=>x.t>nseen).length)};
const nBadge=n=>n?`<span class="nb">${n>9?'9+':n}</span>`:'';
const BELL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg>';
const nLabel=n=>n===1?tr('1 notificação'):tr('{n} notificações',{n});
const bellHTML=()=>{const n=nCount();return`<button id="bell" class="bell" data-a="notif" aria-label="${tr('Notificações')}${n?' · '+nLabel(n):''}">${BELL}${nBadge(n)}</button>`};
// Contador vermelho na aba Perfil, no sino e no ícone do app instalado
// Última foto do perfil guardada no aparelho: a barra mostra o avatar antes de o perfil chegar do servidor
const phKey=()=>'xiloPh_'+(user?user.uid:'');
function keepPhoto(p){try{if(user){if(p)localStorage.setItem(phKey(),p);else localStorage.removeItem(phKey())}}catch(e){}}
function lastPhoto(){try{return user?localStorage.getItem(phKey())||'':''}catch(e){return''}}
function navBadge(){const n=nCount(),pb=$('nav [data-v=friends] b'),ph=me?me.photo:lastPhoto();
  if(pb){const h=(ph?av(ph,me?me.name:'',24):NAVP)+nBadge(n);if(pb.dataset.h!==h){pb.dataset.h=h;pb.innerHTML=h}
    pb.parentNode.setAttribute('aria-label',NAVL.friends+(n?' · '+nLabel(n):''))}
  const bl=$('#bell');if(bl&&!sheet)bl.outerHTML=bellHTML();
  try{if(navigator.setAppBadge){if(n)navigator.setAppBadge(n);else navigator.clearAppBadge()}}catch(e){}}
function openNotif(){nOpenSeen=nseen||0;nseen=Date.now();try{localStorage.setItem('xiloSeen_'+user.uid,nseen)}catch(e){}setDoc(uref('prefs','notif'),{seen:nseen}).catch(console.error);sheet='notif'}
// ---------- Notificações push (Firebase Cloud Messaging) ----------
// Por aparelho, só quando a pessoa liga em Configurações. O token fica em users/{uid}/devices/{id}; as Cloud Functions
// (functions/) mandam o push quando chega pedido de amizade, amizade aceita, empréstimo ou correção no catálogo.
// Um service worker só do push (push-sw.js, escopo /push/) mostra a notificação; o toque abre o sino (?notif=1).
const VAPID='BAgFX51tMmnzEuMUlVWFk3PCgxrJP-eM-GhiTBe6OdkRsEV6u6295qAb13MlexFOfbFctdHd2UKNYIeWEOhZeIA';
const IOS_DEV=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
const IS_STANDALONE=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushKey=()=>'xiloPush_'+(user?user.uid:'');
const pushOn=()=>{try{return!!(user&&localStorage.getItem(pushKey()))}catch(e){return false}};
function pushState(){if(IOS_DEV&&!IS_STANDALONE())return'install';
  if(!VAPID||VAPID.startsWith('__')||!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))return'unsupported';
  return pushOn()?'on':'off'}
const msgSdk=()=>import("https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js");
function deviceLabel(){const ua=navigator.userAgent,os=/Android/.test(ua)?'Android':IOS_DEV?'iPhone/iPad':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'Aparelho',
  br=/Edg\//.test(ua)?'Edge':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'Navegador';return br+' · '+os}
async function enablePush(){const perm=await Notification.requestPermission();
  if(perm!=='granted'){msg(tr('As notificações estão bloqueadas para o Xilo. Libere nas configurações do navegador ou do celular e tente de novo.'));return}
  const m=await msgSdk(),reg=await navigator.serviceWorker.register('/push-sw.js',{scope:'/push/'});
  const token=await m.getToken(m.getMessaging(app),{vapidKey:VAPID,serviceWorkerRegistration:reg});
  const id=crypto.randomUUID();await setDoc(doc(db,'users',user.uid,'devices',id),{token,label:deviceLabel(),at:Date.now()});
  localStorage.setItem(pushKey(),id);msg(tr('Notificações ligadas neste aparelho.'),1)}
async function disablePush(){const id=localStorage.getItem(pushKey());
  try{const m=await msgSdk();await m.deleteToken(m.getMessaging(app))}catch(e){/* já não havia token */}
  if(id)await deleteDoc(doc(db,'users',user.uid,'devices',id));localStorage.removeItem(pushKey())}
let pushBusy=false;
async function togglePush(){const st=pushState();if(pushBusy)return;
  if(st==='install'){msg(tr('No iPhone, instale o app na tela de início (Compartilhar › Adicionar à Tela de Início) e abra por lá para ligar as notificações.'));return}
  if(st==='unsupported'){msg(tr('Este navegador não recebe notificações.'));return}
  if(!navigator.onLine){msg(tr('Sem conexão. Conecte-se para mudar as notificações.'));return}
  pushBusy=true;renderSheet();
  try{if(st==='on'){await disablePush();msg(tr('Notificações desligadas neste aparelho.'),1)}else await enablePush()}
  catch(e){console.error('[push]',e);msg(tr('Não foi possível mudar as notificações. Tente de novo.'))}
  finally{pushBusy=false;renderSheet()}}
function notifUI(){navBadge();if(sheet==='notif')renderSheet()}
function listenSocial(){stopSocial();if(!user)return;const u=user.uid,sk='xiloSeen_'+u;{const c=+localStorage.getItem(sk);if(c)nseen=c}const on=(q,f)=>{let n=0,un=null,t=0,live=true;const sub=()=>{un=onSnapshot(q,x=>{n=0;f(x);notifUI()},e=>{console.warn('[notificações]',e);if(live&&RETRY_CODES.has(e.code))t=setTimeout(()=>{if(live)sub()},RETRY_MS[Math.min(n++,RETRY_MS.length-1)])})};sub();nUnsub.push(()=>{live=false;clearTimeout(t);if(un)un()})};
  on(query(collection(db,'requests'),where('to','==',u)),x=>{social.inc=x.docs.map(d=>d.data())});
  // Pedidos enviados também desde a abertura: a aba Perfil já os tem quando é aberta
  on(query(collection(db,'requests'),where('from','==',u)),x=>{social.out=x.docs.map(d=>d.data())});
  on(query(collection(db,'loans'),where('borrower','==',u)),x=>{social.loans=x.docs.map(d=>d.data())});
  on(query(collection(db,'users',u,'friends'),where('acc','==',1)),x=>{accs=x.docs.map(d=>({...d.data(),uid:d.id}));
    for(const f of accs)if(!S.friends.some(y=>y.uid===f.uid))S.friends.push({uid:f.uid,name:f.name,photo:f.photo||'',at:f.at})});
  getDocs(collection(db,'users',u,'blocked')).then(g=>{blocked=g.docs.map(d=>({...d.data(),uid:d.id}));notifUI()}).catch(e=>console.warn('[bloqueios]',e));
  getDoc(uref('prefs','notif')).then(g=>{nseen=Math.max(nseen||0,(g.exists()&&g.data().seen)||0);try{localStorage.setItem(sk,nseen)}catch(e){}notifUI()}).catch(e=>{console.error(e);if(nseen==null){nseen=0;notifUI()}})}
function stopSocial(){nUnsub.forEach(f=>f());nUnsub=[];accs=[];nseen=null;blocked=[];rep=null;try{navigator.clearAppBadge&&navigator.clearAppBadge()}catch(e){}}
function notifSheet(){const n=notifs(),nw=x=>x.t>nOpenSeen?'<i class="dot" aria-label="'+tr('Nova')+'"></i>':'';
  const ev=n.ev.map(x=>x.k==='acc'?`<button class="row" data-a="nfopen" data-uid="${x.f.uid}">${av(x.f.photo,x.f.name,40)}<div class="m"><div>${tr('{n} aceitou seu pedido de amizade',{n:`<b>${esc(x.f.name)}</b>`})}</div><div class="ba">${fdt(x.t)}</div></div>${nw(x)}</button>`
    :x.k==='loan'?`<div class="row">${cover({title:x.l.title,cover:x.l.cover})}<div class="m"><div>${tr('{n} emprestou “{t}” para você',{n:`<b>${esc(x.l.ownerName)}</b>`,t:esc(x.l.title)})}</div><div class="ba">${fdt(x.t)}</div></div>${nw(x)}</div>`
    :`<button class="row" data-a="close2"><span class="cv" style="display:grid;place-items:center;background:var(--soft);font-size:18px">✎</span><div class="m"><div>${x.n===1?tr('1 correção do catálogo esperando sua aprovação'):tr('{n} correções do catálogo esperando sua aprovação',{n:x.n})}</div><div class="ba">${tr('Veja no fim do Perfil')}</div></div>${nw(x)}</button>`).join('');
  return`<div class="sh" data-a="close"><div><h2>${tr('Notificações')}</h2>
  ${n.req.length?`<h3 style="margin-top:0">${tr('Pedidos de amizade')}</h3>${n.req.map(r=>`<div class="row"><button class="rl" data-a="iopen" data-uid="${r.from}">${av(r.fromPhoto,r.fromName,40)}<div class="m"><div class="bt">${esc(r.fromName)}</div><div class="ba">${tr('quer ser seu amigo')}${r.at?' · '+fdt(r.at):''}</div></div></button><button class="sb" data-a="fdec" data-id="${r.from}_${r.to}">${tr('Recusar')}</button><button class="sb pr" data-a="facc" data-uid="${r.from}">${tr('Aceitar')}</button></div>`).join('')}`:''}
  ${ev?`<h3${n.req.length?'':' style="margin-top:0"'}>${tr('Novidades')}</h3>${ev}`:''}
  ${n.req.length||ev?'':`<p class="empty">${tr('Nenhuma notificação por enquanto.')}</p>`}
  </div></div>`}
async function loadSocial(){if(!user)return;loadEdits();const u=user.uid;try{
  const[a,b,c,f]=await Promise.all([getDocs(query(collection(db,'requests'),where('to','==',u))),getDocs(query(collection(db,'requests'),where('from','==',u))),getDocs(query(collection(db,'loans'),where('borrower','==',u))),getDocs(collection(db,'users',u,'friends'))]);
  social.inc=a.docs.map(d=>d.data());social.out=b.docs.map(d=>d.data());social.loans=c.docs.map(d=>d.data());// O nome gravado na amizade é o da época do pedido: usa o que já se sabe do perfil, para não piscar o nome antigo
  const known=Object.fromEntries(S.friends.map(x=>[x.uid,x]));S.friends=f.docs.map(d=>{const k=known[d.id];return{...d.data(),uid:d.id,...(k?{name:k.name,photo:k.photo||''}:{})}});
  // Desenha já com o que chegou; nomes e fotos atualizados dos amigos vêm depois (a ordem sai de friendsSorted, na hora de desenhar)
  if(tab==='friends'&&!sheet&&!fview)render();
  const stored=Object.fromEntries(f.docs.map(d=>[d.id,d.data()])),ids=Object.keys(stored);
  const pr=await Promise.all(ids.map(id=>getDoc(doc(db,'profiles',id)).catch(()=>null)));let ch=false;
  pr.forEach((g,i)=>{if(!g||!g.exists())return;const id=ids[i],name=g.data().name,photo=g.data().photo||'',s=stored[id],x=S.friends.find(y=>y.uid===id);
    if(x&&(x.name!==name||(x.photo||'')!==photo)){Object.assign(x,{name,photo});ch=true}
    // Grava o nome e a foto atuais na amizade, para o próximo carregamento já abrir certo
    if(name&&(s.name!==name||(s.photo||'')!==photo))setDoc(doc(db,'users',u,'friends',id),{name,photo},{merge:true}).catch(console.error)});
  if(ch&&tab==='friends')render()}catch(e){console.error(e)}}
// Grade de amigos: só o primeiro nome embaixo da foto (o nome completo fica no aria-label e no title)
const firstName=n=>String(n||'').trim().split(/\s+/)[0]||'?';
const friendsSorted=()=>[...S.friends].sort((x,y)=>(x.name||'').localeCompare(y.name||'',LG,{sensitivity:'base'})||x.uid.localeCompare(y.uid));
let pq;function searchPeople(q){clearTimeout(pq);social.q=q;q=q.trim();const box=$('#pres');if(q.length<2){social.res=undefined;if(box)box.innerHTML='';return}
  social.res=null;if(box)box.innerHTML=peopleHTML();
  pq=setTimeout(async()=>{try{const col=collection(db,'profiles');let docs;
    if(q.includes('@'))docs=(await getDocs(query(col,where('eh','==',await sha(q.toLowerCase())),limit(10)))).docs;
    else{const n=nz(q),[x,y]=await Promise.all([getDocs(query(col,where('nameLower','>=',n),where('nameLower','<=',n+'\uf8ff'),limit(10))),getDocs(query(col,where('nw','array-contains',n),limit(10)))]);docs=[...x.docs,...y.docs]}
    const seen=new Set();social.res=docs.map(d=>d.data()).filter(p=>p.uid&&!seen.has(p.uid)&&seen.add(p.uid))}catch(e){console.error(e);social.res=[]}
    const b=$('#pres');if(b)b.innerHTML=peopleHTML()},400)}
function peopleHTML(){const l=social.res&&notBlocked(social.res,blocked);if(l===undefined)return'';if(l===null)return`<p class="ba">${tr('Buscando…')}</p>`;if(!l.length)return`<p class="ba">${tr('Ninguém encontrado.')}</p>`;
  return l.map(p=>{const fr=S.friends.some(f=>f.uid===p.uid),o=social.out.some(r=>r.to===p.uid),i=social.inc.some(r=>r.from===p.uid);
    const act=p.uid===user.uid?`<span class="ba">${tr('Você')}</span>`:fr?`<span class="ba">${tr('Já são amigos')}</span>`:o?`<span class="ba">${tr('Pedido enviado')}</span>`:`<button class="sb pr" data-a="${i?'facc':'freq'}" data-uid="${p.uid}">${tr(i?'Aceitar':'Adicionar')}</button>`;
    return`<div class="row">${av(p.photo,p.name,40)}<div class="m"><div class="bt">${esc(p.name)}</div></div>${act}</div>`}).join('')}
async function openInvite(id){if(!user){sessionStorage.setItem('xiloAdd',id);return}if(id===user.uid)return;
  try{const g=await getDoc(doc(db,'profiles',id));if(g.exists()){social.res=[g.data()];tab='friends';sheet=null;fview=null;await loadSocial();render()}}catch(e){fail(e)}}
// reqBusy: pessoas com pedido (ou aceite) sendo gravado; um segundo toque antes de terminar é ignorado
const reqBusy=new Set();
async function sendReq(uid){const p=(social.res||[]).find(x=>x.uid===uid);if(!p||reqBusy.has(uid))return;
  if(social.inc.some(r=>r.from===uid))return acceptReq(uid);
  const r={from:user.uid,to:uid,fromName:me.name,fromPhoto:me.photo,toName:p.name,toPhoto:p.photo||'',at:Date.now()};
  reqBusy.add(uid);try{await setDoc(doc(db,'requests',user.uid+'_'+uid),r);social.out=upsertReq(social.out,r);social.res=undefined;social.q='';render()}catch(e){fail(e)}finally{reqBusy.delete(uid)}}
async function acceptReq(uid){const r=social.inc.find(x=>x.from===uid);if(!r||reqBusy.has(uid))return;reqBusy.add(uid);try{const w=writeBatch(db),at=Date.now();
  w.set(doc(db,'users',user.uid,'friends',uid),{name:r.fromName,photo:r.fromPhoto||'',at});
  w.set(doc(db,'users',uid,'friends',user.uid),{name:me.name,photo:me.photo,at,acc:1});
  w.delete(doc(db,'requests',uid+'_'+user.uid));await w.commit();
  social.inc=social.inc.filter(x=>reqKey(x)!==reqKey(r));S.friends=upsertFriend(S.friends,{uid,name:r.fromName,photo:r.fromPhoto||'',at});msg(tr('Amigo adicionado!'),1);if(fview&&fview.incoming){fview=null;openFriend(uid);return}render()}catch(e){fail(e)}finally{reqBusy.delete(uid)}}
async function dropReq(id,inc){try{await deleteDoc(doc(db,'requests',id));if(fview&&(fview.pending||fview.incoming))fview=null;if(inc)social.inc=social.inc.filter(x=>x.from+'_'+x.to!==id);else social.out=social.out.filter(x=>x.from+'_'+x.to!==id);render()}catch(e){fail(e)}}
async function unfriend(uid){try{const w=writeBatch(db);w.delete(doc(db,'users',user.uid,'friends',uid));w.delete(doc(db,'users',uid,'friends',user.uid));await w.commit();
  S.friends=S.friends.filter(f=>f.uid!==uid);fview=null;render()}catch(e){fail(e)}}
// Perfil de quem recebeu meu pedido: ainda sem amizade, as regras não deixam ler a biblioteca; mostra só foto, nome e o pedido
function openPending(uid){if(S.friends.some(x=>x.uid===uid))return openFriend(uid);const r=social.out.find(x=>x.to===uid);if(!r)return;
  fview={uid,name:r.toName,photo:r.toPhoto||'',pending:r.from+'_'+r.to,books:[]};arm=null;scrollTo(0,0);render();
  getDoc(doc(db,'profiles',uid)).then(g=>{if(g.exists()&&fview&&fview.uid===uid){fview.bio=normBio(g.data().bio);render()}}).catch(console.warn)}
// Perfil de quem me mandou um pedido: só foto, nome e bio, com aceitar, recusar, denunciar e bloquear
function openIncoming(uid){const r=social.inc.find(x=>x.from===uid);if(!r)return;sheet=null;tab='friends';lview=null;
  fview={uid,name:r.fromName,photo:r.fromPhoto||'',incoming:r.from+'_'+r.to,books:[]};arm=null;scrollTo(0,0);render();
  getDoc(doc(db,'profiles',uid)).then(g=>{if(g.exists()&&fview&&fview.uid===uid){fview.bio=normBio(g.data().bio);render()}}).catch(console.warn)}
// ---------- Bloquear e denunciar (js/safety.js) ----------
// Bloquear: grava users/{eu}/blocked/{uid}, desfaz a amizade e apaga os pedidos entre os dois, num lote só.
// As regras impedem a pessoa bloqueada de mandar pedidos novos; ela não é avisada.
async function blockUser(uid){const f=fview&&fview.uid===uid?fview:null;if(!user||!f||uid===user.uid)return;
  const reqs=[...social.inc.filter(r=>r.from===uid),...social.out.filter(r=>r.to===uid)].map(r=>r.from+'_'+r.to);
  try{const w=writeBatch(db);w.set(doc(db,'users',user.uid,'blocked',uid),{name:f.name||'',photo:f.photo||'',at:Date.now()});
    if(S.friends.some(x=>x.uid===uid)){w.delete(doc(db,'users',user.uid,'friends',uid));w.delete(doc(db,'users',uid,'friends',user.uid))}
    reqs.forEach(id=>w.delete(doc(db,'requests',id)));await w.commit();
    blocked=[...blocked.filter(x=>x.uid!==uid),{uid,name:f.name||'',photo:f.photo||''}];S.friends=S.friends.filter(x=>x.uid!==uid);
    social.inc=social.inc.filter(r=>r.from!==uid);social.out=social.out.filter(r=>r.to!==uid);accs=accs.filter(x=>x.uid!==uid);
    fview=null;arm=null;render();navBadge();msg(tr('{n} foi bloqueado.',{n:f.name||tr('Pessoa')}),1)}catch(e){fail(e)}}
async function unblockUser(uid){try{await deleteDoc(doc(db,'users',user.uid,'blocked',uid));blocked=blocked.filter(x=>x.uid!==uid);arm=null;render();msg(tr('Desbloqueado.'),1)}catch(e){fail(e)}}
// Denúncia: escolhe o motivo (e explica, se for "Outro") e grava reports/{eu}_{tipo}_{alvo}.
// Uma por alvo: denunciar de novo cai na regra (não dá para alterar) e só avisa que já foi enviada.
function openReport(kind,target,name){if(!user||!target)return;rep={kind,target,name:name||'',reason:'',text:'',busy:false,back:sheet};sheet='rep';arm=null;render()}
async function sendReport(){const r=rep;if(!r||r.busy)return;const d=reportDoc({by:user.uid,kind:r.kind,target:r.target,name:r.name,reason:r.reason,text:r.text});if(!d)return;
  r.busy=true;renderSheet();const back=()=>{rep=null;sheet=typeof r.back==='number'&&byId(r.back)?r.back:null;render()};
  try{await setDoc(doc(db,'reports',reportId(user.uid,r.kind,r.target)),d);back();msg(tr('Denúncia enviada. Obrigado por avisar!'),1)}
  catch(e){console.error(e);if(e.code==='permission-denied'){back();msg(tr('Você já denunciou isso. Obrigado!'),1)}else{r.busy=false;renderSheet();fail(e)}}}
function repSheet(){const r=rep,ok=!!reportDoc({by:user.uid,kind:r.kind,target:r.target,reason:r.reason,text:r.text});
  return`<div class="sh" data-a="close"><div><h2>${tr(r.kind==='user'?'Denunciar {n}':'Denunciar “{n}”',{n:esc(r.name)})}</h2>
  <p class="ba" style="margin:-4px 0 12px">${tr(r.kind==='user'?'A denúncia é anônima: a pessoa não fica sabendo quem denunciou.':'A denúncia vai para a equipe do Xilo, que revisa o livro no catálogo.')}</p>
  ${REASONS[r.kind].map(([k,t])=>`<button class="chip ${r.reason===k?'on':''}" style="display:block;width:100%;text-align:left;margin:0 0 8px" data-a="rreason" data-v="${k}" aria-pressed="${r.reason===k}">${tr(t)}</button>`).join('')}
  <label for="rtext">${tr(r.reason==='other'?'Conte o que aconteceu':'Detalhes (opcional)')}</label><textarea id="rtext" data-a="rtext" maxlength="${REPORT_TEXT_MAX}" rows="3">${esc(r.text)}</textarea>
  <button class="btn" style="background:#c0392b" data-a="rsend"${ok&&!r.busy?'':' disabled'}>${tr(r.busy?'Enviando…':'Enviar denúncia')}</button><button class="btn ghost" data-a="rcancel"${r.busy?' disabled':''}>${tr('Cancelar')}</button></div></div>`}
// Rodapé do perfil de outra pessoa: denunciar e bloquear (bloquear pede um segundo toque)
const safetyHTML=f=>`<div style="display:flex;justify-content:center;gap:22px;margin-top:14px"><button class="lnk" style="margin:0;color:var(--mute)" data-a="rep" data-k="user" data-uid="${f.uid}">${tr('Denunciar')}</button><button class="lnk" style="margin:0;color:#c0392b" data-a="blk" data-uid="${f.uid}">${tr(arm==='bl'?'Toque de novo para bloquear':'Bloquear')}</button></div>`;
async function openFriend(uid){const f=S.friends.find(x=>x.uid===uid);if(!f)return;fview={...f,books:null};arm=null;render();
  // Bio (perfil público) e redes (só amigos) chegam à parte, sem segurar a biblioteca
  Promise.all([getDoc(doc(db,'profiles',uid)).catch(()=>null),getDoc(linksRef(uid)).catch(e=>{console.warn('[redes]',e);return null})]).then(([p,l])=>{if(!fview||fview.uid!==uid)return;
    fview.bio=normBio(p&&p.exists()&&p.data().bio);fview.links=cleanLinks(l&&l.exists()?l.data():{});render()});
  try{const[g,gl]=await Promise.all([getDocs(collection(db,'users',uid,'books')),getDocs(collection(db,'users',uid,'lists')).catch(e=>{console.warn('[listas]',e);return{docs:[]}})]);if(fview&&fview.uid===uid){fview.books=g.docs.map(d=>norm(d.data())).sort((a,b)=>b.id-a.id);fview.lists=sortLists(gl.docs.map(d=>fromDoc(d.id,d.data(),false)));render()}}catch(e){fail(e);if(fview)fview.books=[];render()}}
// Empréstimo: o dono registra; para amigos grava também loans/{dono}_{livro}, que o amigo consegue ler
const loanRef=b=>doc(db,'loans',user.uid+'_'+b.id);
function lendTo(b,who){b.lent=true;b.lentTo=who;b.lentAt=today();lendOther=null;save();
  if(who.uid)setDoc(loanRef(b),{owner:user.uid,ownerName:me?me.name:'',borrower:who.uid,borrowerName:who.name,bookId:b.id,title:b.title,author:b.author,cover:b.cover||'',at:b.lentAt,ts:Date.now()}).catch(fail)}
function giveBack(b){if(b.lentTo&&b.lentTo.uid)deleteDoc(loanRef(b)).catch(fail);b.lent=false;delete b.lentTo;delete b.lentAt}
function shareInvite(){const url=inviteURL();if(navigator.share)navigator.share({title:'Xilo Lib',text:tr('Vamos ser amigos no Xilo Lib!'),url}).catch(()=>{});
  else navigator.clipboard.writeText(url).then(()=>msg(tr('Link copiado.'),1),()=>msg(url,1))}
// Link de livro (?livro=cid): abre para quem recebe a mesma janela de adicionar um livro do catálogo.
// A prévia do link é a do app (site estático: sem servidor para gerar a capa de cada livro).
const SHARE_I='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9"/></svg>';
// ---------- Compartilhar nos stories ----------
// A imagem é desenhada aqui (js/story.js). Capas sem CORS (Google Livros) vêm pela function storyCover.
let story=null;// {bid, style, urls:{estilo:objectURL}, blobs:{estilo:Blob}, imgP: a capa (uma busca só)}
function openStory(b){if(!b)return;let st='classico';try{st=localStorage.getItem('xiloStory')||st}catch(e){}
  story={bid:b.id,style:ST.STYLES.includes(st)?st:'classico',urls:{},blobs:{},imgP:null};sheet='story';render();storyURL()}
function closeStory(){if(story)Object.values(story.urls).forEach(u=>URL.revokeObjectURL(u));story=null}
const canShareFiles=()=>{try{return!!(navigator.canShare&&navigator.canShare({files:[new File([''],'x.jpg',{type:'image/jpeg'})]}))}catch(e){return false}};
// Stories só no celular: no computador (o Windows também compartilha arquivos) o botão envia o link do livro
const canStory=()=>canShareFiles()&&matchMedia('(pointer:coarse)').matches;
const imgLoad=(src,cors)=>new Promise(ok=>{const i=new Image();if(cors)i.crossOrigin='anonymous';i.referrerPolicy='no-referrer';i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=src});
// Capa: a cópia no Storage (covers/{sha1}, feita pelo servidor) ou a própria capa com CORS, o que chegar primeiro;
// sem nenhuma das duas, a function busca, guarda a cópia e devolve
const blobImg=async b=>{const u=URL.createObjectURL(b);try{return await imgLoad(u)}finally{URL.revokeObjectURL(u)}};
async function storyCover(u){if(!u)return null;
  const fromCache=(async()=>{const{m,s}=await stg();const i=await blobImg(await m.getBlob(m.ref(s,await ST.coverKey(u))));if(!i)throw 0;return i})();
  const direct=imgLoad(u,true).then(i=>{if(!i)throw 0;return i});
  // sem CORS no bucket o getBlob não falha: o SDK insiste por até 2 min; depois de 3 s vai para a function
  try{return await Promise.race([Promise.any([fromCache,direct]),new Promise((_,no)=>setTimeout(no,3000))])}catch(e){}
  try{const r=await callFn('storyCover',{url:u},20000);
    return await imgLoad(`data:${r.type};base64,${r.data}`)}catch(e){console.warn('[capa]',e);return null}}
// Capa do story: a grande; se o livro só tem a imagem pequena (200 px, sem o link original), tenta a capa grande pelo ISBN
async function storyImg(b,u){if(String(u||'').startsWith('data:')){const alt=ST.isbnCover(b.isbn),i=alt&&await storyCover(alt);return i&&i.naturalWidth>240?i:imgLoad(u)}
  return(await storyCover(u))||(u!==b.cover&&String(b.cover||'').startsWith('data:')?imgLoad(b.cover):null)}
async function storyURL(){const s=story;if(!s)return;const b=byId(s.bid),st=s.style;if(!b||s.urls[st])return;
  try{const d=ST.storyData({...b,cover:bigOf(b)},{name:me?me.name:'',lang:LG,tr});await Promise.all(ST.FONTS.map(f=>document.fonts.load(f)));
    s.imgP=s.imgP||storyImg(b,d.cover);const img=await s.imgP;
    const cv=document.createElement('canvas');cv.width=ST.W;cv.height=ST.H;ST.drawStory(cv.getContext('2d'),st,d,img);
    const blob=await new Promise(ok=>cv.toBlob(ok,'image/jpeg',.92));if(!blob)throw new Error('imagem');if(story!==s)return;s.blobs[st]=blob;s.urls[st]=URL.createObjectURL(blob)}
  catch(e){console.error(e);if(story===s)msg(tr('Não foi possível montar a imagem.'))}
  if(story===s&&sheet==='story'&&s.style===st)renderSheet()}
async function storyShare(){const s=story;if(!s||!s.blobs[s.style])return;const b=byId(s.bid),name=`xilo-${slug(b?b.title:'')||'livro'}.jpg`;
  const file=new File([s.blobs[s.style]],name,{type:'image/jpeg'});
  if(canShareFiles()){try{await navigator.share({files:[file]})}catch(e){if(e&&e.name!=='AbortError')msg(tr('Não foi possível compartilhar.'))}return}
  const a=document.createElement('a');a.href=s.urls[s.style];a.download=name;document.body.append(a);a.click();a.remove()}
function shareBook(b){if(!b||!b.cid)return;const url=location.origin+location.pathname+'?livro='+encodeURIComponent(b.cid),text=tr('{t}, de {a}',{t:b.title,a:b.author});
  if(navigator.share)navigator.share({title:b.title,text,url}).catch(()=>{});
  else navigator.clipboard.writeText(url).then(()=>msg(tr('Link copiado.'),1),()=>msg(url,1))}
async function openShared(cid){if(!user){sessionStorage.setItem('xiloBook',cid);return}
  try{const g=await getDoc(doc(db,'catalog',cid));if(!g.exists()){msg(tr('Livro não encontrado.'));return}
    const r=catRes(g),own=findOwned(S.books,r);fview=null;lview=null;arm=null;
    if(own){sheet=own.id;lendOther=null;logDay=0;pgDraft=null;render();msg(tr('Este livro já está na sua biblioteca.'));return}
    draft={title:'',author:'',pages:'',cover:'',fmts:['p'],status:''};pickRes(r);sheet='new';render()}catch(e){fail(e)}}
const loadQR=()=>window.qrcode?Promise.resolve():new Promise((ok,no)=>{const e=document.createElement('script');e.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';e.onload=ok;e.onerror=no;document.head.appendChild(e)});
async function showQR(){sheet='qr';render();try{await loadQR();const q=qrcode(0,'M');q.addData(inviteURL());q.make();qrImg=q.createDataURL(8,2);if(sheet==='qr')render()}catch(e){fail(e)}}
function viewFriends(){if(fview)return viewFriend();const sec=(t,h)=>h?`<h3>${t}</h3>${h}`:'';
  const lentOut=S.books.filter(b=>b.lent);
  return`<div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h1 class="m0">${tr('Perfil')}</h1><div style="display:flex;gap:10px"><button class="bell" data-a="settings" aria-label="${tr('Configurações')}">${MI.gear}</button>${bellHTML()}</div></div>
  <div class="card"><div class="prof">${av(me&&me.photo,me&&me.name,52)}<h2 class="m0">${esc(me?me.name:'')}</h2></div>
  ${bioHTML(me&&me.bio)}${netsHTML(myLinks)}${me&&(me.bio||Object.keys(myLinks).length)?'':`<button class="lnk" style="margin:12px 0 0" data-a="pedit">${tr('Adicionar bio e redes')}</button>`}
  <div class="two"><button class="btn" data-a="myqr">${tr('Meu QR code')}</button><button class="btn soft" data-a="share">${tr('Compartilhar convite')}</button></div>
  </div>
  <h3>${tr('Adicionar amigo')}</h3><div class="hrow"><input data-a="ps" type="search" placeholder="${tr('Nome ou e-mail')}" aria-label="${tr('Adicionar amigo')}: ${tr('Nome ou e-mail')}" value="${esc(social.q||'')}" autocomplete="off">${CAM?`<button style="flex:none;width:46px;display:grid;place-items:center;background:var(--soft);border:1px solid var(--line);border-radius:12px" data-a="scanqr" aria-label="${tr('Escanear QR code')}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg></button>`:''}</div><div id="pres" style="margin-top:8px">${peopleHTML()}</div>
  ${editsHTML()}
  ${sec(tr('Pedidos enviados'),social.out.map(r=>`<div class="row"><button class="rl" data-a="popen" data-uid="${r.to}">${av(r.toPhoto,r.toName,40)}<div class="m"><div class="bt">${esc(r.toName)}</div><div class="ba">${tr('Pedido enviado')}</div></div></button><button class="sb" data-a="fcan" data-id="${r.from}_${r.to}">${tr('Cancelar pedido')}</button></div>`).join(''))}
  <h3>${tr('Amigos')}${S.friends.length?' · '+S.friends.length:''}</h3>${S.friends.length?`<div class="fgrid">${friendsSorted().map(f=>`<button data-a="fopen" data-uid="${f.uid}" aria-label="${esc(f.name)}" title="${esc(f.name)}">${av(f.photo,f.name,60)}<span>${esc(firstName(f.name))}</span></button>`).join('')}</div>`:`<p class="empty">${tr('Você ainda não tem amigos. Mande seu QR code ou o link de convite.')}</p>`}
  ${sec(tr('Emprestados para mim'),social.loans.map(l=>`<div class="row">${cover({title:l.title,cover:l.cover})}<div class="m"><div class="bt">${esc(l.title)}</div><div class="ba">${tr('de {n}',{n:esc(l.ownerName)})} · ${tr('desde {d}',{d:fd(l.at)})}</div></div></div>`).join(''))}
  ${sec(tr('Emprestei'),lentOut.map(b=>`<button class="row" data-a="open" data-id="${b.id}">${cover(b)}<div class="m"><div class="bt">${esc(b.title)}</div><div class="ba">${tr('para {n}',{n:esc(b.lentTo&&b.lentTo.name||tr('alguém'))})}${b.lentAt?' · '+tr('desde {d}',{d:fd(b.lentAt)}):''}</div></div></button>`).join(''))}`}
// Ícones do menu da conta (traço, 20px)
const mi=d=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const MI={img:mi('M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M9 7a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M21 15l-5-5L5 21'),up:mi('M12 20V9 M7 14l5-5 5 5 M5 4h14'),bell:mi('M10.268 21a2 2 0 0 0 3.464 0 M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326'),dl:mi('M12 4v11 M7 10l5 5 5-5 M5 20h14'),new:mi('M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6-4.5-4.1 6-.7z'),doc:mi('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6'),
  lock:mi('M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z M8 11V7a4 4 0 0 1 8 0v4'),out:mi('M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3 M10 16l-4-4 4-4 M6 12h10'),del:mi('M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6'),
  edit:mi('M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4'),block:mi('M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M5.6 5.6l12.8 12.8'),ref:mi('M20 11a8 8 0 0 0-14.6-4.5L4 8 M4 4v4h4 M4 13a8 8 0 0 0 14.6 4.5L20 16 M20 20v-4h-4'),
  gear:mi('M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0z')};
// Configurações (engrenagem no Perfil): perfil, conta e sobre. "Pessoas bloqueadas" abre a lista à parte (sheet 'blocked').
function setSheet(){const row=(a,ic,t,x='',arrow=true,cls='')=>`<button class="mrow${cls}" data-a="${a}">${ic}<span>${t}</span>${x?`<em>${x}</em>`:''}${arrow?'<i>›</i>':''}</button>`,
    link=(h,ic,t,x='')=>`<a class="mrow" href="${h}" target="_blank" rel="noopener">${ic}<span>${t}</span>${x?`<em>${x}</em>`:''}<i>›</i></a>`;
  return`<div class="sh" data-a="close"><div><h2>${tr('Configurações')}</h2>
  <h3 class="sth">${tr('Perfil')}</h3>${row('pedit',MI.edit,tr('Editar perfil'))}${row('blist',MI.block,tr('Pessoas bloqueadas'),blocked.length?String(blocked.length):'')}
  <h3 class="sth">${tr('Conta')}</h3><p class="ba" style="margin:0 0 4px">${tr('Conectado como')} <b style="color:var(--ink)">${esc(user.email||'')}</b></p>
  ${(()=>{const st=pushState();return row('push',MI.bell,tr('Notificações neste aparelho'),pushBusy?tr('Aguarde…'):tr({on:'Ligadas',off:'Desligadas',install:'Instale o app',unsupported:'Indisponível'}[st]),false)})()}
  ${row('impopen',MI.up,tr('Importar dados'),'Goodreads')}${row('export',MI.dl,tr('Baixar meus dados'))}${row('logout',MI.out,tr('Sair'),'',false)}${row('delacct',MI.del,tr('Excluir minha conta'),'',false,' red')}
  <h3 class="sth">${tr('Sobre')}</h3>${link('novidades.html',MI.new,tr('Novidades'),VERSION)}${link('termos.html',MI.doc,tr('Termos de uso'))}${link('privacidade.html',MI.lock,tr('Privacidade'))}
  ${isAdmin?`<h3 class="sth">Admin</h3>${row('admopen',MI.lock,tr('Painel admin'))}`:''}
  </div></div>`}
function blockedSheet(){return`<div class="sh" data-a="close"><div><button class="lnk" style="margin:0 0 10px" data-a="settings">‹ ${tr('Configurações')}</button><h2>${tr('Pessoas bloqueadas')}</h2>
  <p class="ba" style="margin:-4px 0 12px">${tr('Quem você bloqueia não consegue mandar pedidos de amizade e não é avisado.')}</p>
  ${blocked.length?blocked.map(p=>`<div class="row">${av(p.photo,p.name,40)}<div class="m"><div class="bt">${esc(p.name||tr('Pessoa'))}</div></div><button class="sb" data-a="unblk" data-uid="${p.uid}">${tr('Desbloquear')}</button></div>`).join(''):`<p class="empty">${tr('Você não bloqueou ninguém.')}</p>`}
  </div></div>`}
// Livro da biblioteca de um amigo: abre o formulário de novo livro já preenchido (só os dados da edição, nada da leitura dele).
// Se eu já tenho o livro, abre o meu. Retorna true quando já desenhou a tela.
function fromFriend(id){const fb=fview&&fview.books&&fview.books.find(x=>x.id===id);if(!fb)return true;
  const own=findOwned(S.books,fb);if(own){sheet=own.id;arm=null;lendOther=null;logDay=0;pgDraft=null;render();msg(tr('Este livro já está na sua biblioteca.'));return true}
  draft={title:fb.title||'',author:fb.author||'',pages:fb.pages?String(fb.pages):'',cover:fb.cover||'',fmts:['p'],status:'',cid:fb.cid||'',cv:fb.cv||0,isbn:fb.isbn||'',
    gen:[...(fb.gen||[])],sub:fb.sub||'',pub:fb.pub||'',pyear:fb.pyear||'',lang:fb.lang||'',ed:fb.ed||'',srcLabel:tr('biblioteca de {n}',{n:fview.name}),fromFriend:true};
  secOpen.det=false;sheet='new';arm=null;return false}
function viewFriend(){const f=fview,B=f.books;
  const head=`<button class="lnk" style="margin:0 0 14px" data-a="fback">‹ ${tr('Voltar')}</button><div class="prof" style="margin-bottom:6px">${av(f.photo,f.name,56)}<h1 class="m0">${esc(f.name)}</h1></div>${bioHTML(f.bio)}${f.pending?'':netsHTML(f.links)}`;
  if(f.pending)return head+`<p class="ba" style="margin:4px 0 18px">${tr('Pedido enviado. Quando {n} aceitar, você vai ver a biblioteca e as listas.',{n:esc(f.name)})}</p><button class="btn ghost" data-a="fcan" data-id="${f.pending}">${tr('Cancelar pedido')}</button>${safetyHTML(f)}`;
  if(f.incoming)return head+`<p class="ba" style="margin:4px 0 18px">${tr('{n} quer ser seu amigo. Aceitando, um vê a biblioteca e as listas do outro.',{n:esc(f.name)})}</p><button class="btn" data-a="facc" data-uid="${f.uid}">${tr('Aceitar')}</button><button class="btn ghost" data-a="fdec" data-id="${f.incoming}">${tr('Recusar')}</button>${safetyHTML(f)}`;
  if(!B)return head+`<p class="empty">${tr('Carregando…')}</p>`;
  const has=b=>findOwned(S.books,b)?`<div class="ba">✓ ${tr('Na sua biblioteca')}</div>`:'';
  const row=(b,r)=>`<button class="row" data-a="fbook" data-id="${b.id}">${cover(b)}<div class="m"><div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author)}</div>${r||''}${has(b)}</div>${stars(b.rating)}</button>`;
  const FL=[{id:FAV,name:tr('Favoritos'),B:booksOf(FAV,B)},...(f.lists||[]).map(L=>({id:L.id,name:L.name,B:booksOf(L,B)}))].filter(x=>x.B.length);
  if(f.list){const x=FL.find(y=>y.id===f.list);if(x)return`<button class="lnk" style="margin:0 0 14px" data-a="flback">‹ ${esc(f.name)}</button><h1 style="margin-bottom:6px">${esc(x.name)}</h1><p class="ba" style="margin:0 0 14px">${lcount(x.B)}</p>${x.B.map(b=>row(b)).join('')}`;f.list=null}
  const rd=B.filter(b=>b.status==='reading'),rdY=B.filter(b=>b.reads.some(r=>ry(r)===CY)),mine=B.filter(b=>b.lentTo&&b.lentTo.uid===user.uid);
  return`${head}
  ${FL.length?`<h3>${tr('Listas')}</h3>${FL.map(x=>listRow(x,'flist')).join('')}`:''}
  ${mine.length?`<h3>${tr('Emprestados para você')}</h3>${mine.map(b=>row(b)).join('')}`:''}
  ${rd.length?`<h3>${tr('Lendo agora')}</h3>${rd.map(b=>row(b,`<div class="pb"><i style="width:${pct(b)}%"></i></div>`)).join('')}`:''}
  ${rdY.length?`<h3>${tr('Lidos em {y}',{y:CY})} · ${rdY.length}</h3>${rdY.map(b=>row(b)).join('')}`:''}
  <h3>${tr('Biblioteca')} · ${B.length}</h3>${B.length?`<p class="ba" style="margin:-4px 0 10px">${tr('Toque num livro para adicioná-lo à sua biblioteca.')}</p><div class="grid">${B.map(b=>`<button class="bk" data-a="fbook" data-id="${b.id}">${cover(b)}<div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author)}</div>${fmts(b)}${has(b)}</button>`).join('')}</div>`:`<p class="empty">${tr('Nada para mostrar.')}</p>`}
  <button class="btn ghost" data-a="unf" data-uid="${f.uid}"${arm==='uf'?' style="color:#c0392b"':''}>${tr(arm==='uf'?'Toque de novo para desfazer':'Desfazer amizade')}</button>${safetyHTML(f)}`}
const netUI=()=>{const o=$('#off');o.textContent=tr('Sem conexão. Suas mudanças serão enviadas quando voltar.');o.hidden=navigator.onLine};
addEventListener('online',netUI);addEventListener('offline',netUI);netUI();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn(e));
// Aviso de versão nova (faixa no topo, como no GagSplit). O app instalado quase nunca recarrega (a pessoa sai e volta), então continuaria na versão antiga.
// Ao abrir e sempre que o app volta para a tela (no máximo a cada 10 min), confere a versão publicada; se for mais nova,
// oferece atualizar. "×" esconde até a próxima versão nesta sessão.
{const KEY='xiloUpd';let last=0,shown=false;
  const show=v=>{if(shown||sessionStorage.getItem(KEY)===v)return;shown=true;const d=document.createElement('div');d.id='upd';d.setAttribute('role','status');
    d.innerHTML=`<div><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg><span>${tr('Tem versão nova do Xilo Lib.')} <a href="novidades.html" target="_blank" rel="noopener">${tr('O que mudou')}</a></span><button class="go">${tr('Atualizar')}</button><button class="x" aria-label="${tr('Agora não')}">×</button></div>`;
    d.querySelector('.x').onclick=()=>{d.remove();shown=false;try{sessionStorage.setItem(KEY,v)}catch(e){}};
    d.querySelector('.go').onclick=()=>location.reload();
    // No topo, antes da página (fora de #app, que é redesenhado a cada mudança)
    document.body.insertBefore(d,$('#app'))};
  const check=async()=>{if(!navigator.onLine||Date.now()-last<10*60e3)return;last=Date.now();
    try{const r=await fetch('js/version.js?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const v=parseVersion(await r.text());if(v&&isNewer(v,VERSION))show(v)}catch(e){}};
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check()});
  setTimeout(check,5000)}
// Convite para instalar o app no celular, ao abrir o link no navegador.
// Android (Chrome, Edge, Samsung): botão que abre o pedido de instalação do sistema. iPhone/iPad: não existe esse pedido, então mostra o passo a passo do Safari.
// Não aparece se já estiver instalado; "agora não" esconde por 7 dias.
{const UA=navigator.userAgent,IOS=/iPhone|iPad|iPod/.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1),AND=/Android/.test(UA),
  INAPP=/FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Twitter/i.test(UA),
  STANDALONE=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,
  KEY='xiloInst',later=()=>{try{return Date.now()-(+localStorage.getItem(KEY)||0)<7*864e5}catch(e){return false}};
  let bip=null,shown=false;
  const SHARE=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="${tr('Compartilhar')}"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9"/></svg>`;
  const hide=snooze=>{const e=$('#inst');if(e)e.remove();if(snooze)try{localStorage.setItem(KEY,Date.now())}catch(x){}};
  const show=body=>{if(shown||STANDALONE)return;shown=true;const d=document.createElement('div');d.id='inst';d.setAttribute('role','dialog');d.setAttribute('aria-label',tr('Instalar o Xilo Lib'));
    d.innerHTML=`<img src="icon-192.png" alt=""><div class="m"><b>${tr('Instalar o Xilo Lib')}</b><div>${body}</div></div><button class="x" aria-label="${tr('Agora não')}">×</button>`;
    d.querySelector('.x').onclick=()=>hide(1);const go=d.querySelector('.go');if(go)go.onclick=async()=>{if(!bip)return;bip.prompt();const r=await bip.userChoice.catch(()=>null);bip=null;hide(!r||r.outcome!=='accepted')};
    document.body.appendChild(d)};
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();bip=e;if(!later())show(`${tr('Tenha o app na tela inicial, em tela cheia e funcionando sem internet.')}<br><button class="go">${tr('Instalar')}</button>`)});
  addEventListener('appinstalled',()=>hide(0));
  if(!STANDALONE&&!later()){
    if(IOS)setTimeout(()=>show(INAPP?tr('Abra este link no Safari: toque em ••• e escolha “Abrir no navegador”.'):tr('Toque em {i} Compartilhar e depois em “Adicionar à Tela de Início”.',{i:SHARE})),1500);
    else if(AND)setTimeout(()=>{if(!bip)show(INAPP?tr('Abra este link no Chrome: toque em ⋮ e escolha “Abrir no navegador”.'):tr('Toque em ⋮ no menu do navegador e depois em “Instalar app” ou “Adicionar à tela inicial”.'))},4000)}}
render();
// Link de convite (?add=uid): guardado até o login
{const id=new URLSearchParams(location.search).get('add');if(id){sessionStorage.setItem('xiloAdd',id);history.replaceState(null,'',location.pathname)}}
// Toque no push de importação (?admin=imp): abre o painel admin nas importações depois do login
{const q=new URLSearchParams(location.search);if(q.get('admin')){sessionStorage.setItem('xiloAdmin',q.get('admin')==='imp'?'imports':'home');q.delete('admin');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:''))}}
// Toque numa notificação push (?notif=1): abre o sino depois do login
{const q=new URLSearchParams(location.search);if(q.get('notif')){sessionStorage.setItem('xiloNotif','1');q.delete('notif');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:''))}}
// Link de livro (?livro=cid): guardado até o login
{const id=new URLSearchParams(location.search).get('livro');if(id&&id.length<=200&&!id.includes('/')){sessionStorage.setItem('xiloBook',id)}if(id!=null)history.replaceState(null,'',location.pathname)}
if(sessionStorage.getItem('xiloBye')){sessionStorage.removeItem('xiloBye');setTimeout(()=>msg(tr('Sua conta foi excluída.'),1),300)}
document.addEventListener('submit',e=>{if(e.target.dataset.f==='lg'){e.preventDefault();authGo()}});
onAuthStateChanged(auth,u=>startSession(u));
// O aparelho pode já saber que o e-mail foi confirmado enquanto o token ainda diz que não (ex.: o app recarregou
// no meio da confirmação). As regras leem o token: sem renovar, tudo seria recusado até fechar e abrir o app.
async function freshToken(u){try{const t=await u.getIdTokenResult();if(t.claims.email_verified!==true)await u.getIdToken(true)}catch(e){console.warn('[token]',e)}}
let sessSeq=0;
// Quem acabou de entrar vê a tela de carregamento (não a de login) enquanto os dados chegam.
// Na volta do login por redirecionamento, espera o resultado antes de concluir que ninguém entrou.
async function startSession(u){const mine=++sessSeq;
  if(!u&&sessionStorage.getItem('xiloRedir')){sessionStorage.removeItem('xiloRedir');try{await getRedirectResult(auth)}catch(e){console.warn('[login]',e)}if(mine!==sessSeq||auth.currentUser)return}
  if(u&&u.emailVerified){sessionStorage.removeItem('xiloRedir');if(user?.uid!==u.uid&&ready){ready=false;render()}await freshToken(u);if(mine!==sessSeq)return}user=u;stopSocial();if(u&&u.emailVerified){me=null;try{navBadge()}catch(e){}try{await loadAll();listenSocial();loadEdits()}catch(e){console.error(e);msg(tr('Não foi possível carregar seus dados.'))}}else{S={books:[],sessions:[],goal:350,yg:{},notes:{},friends:[],lists:[]};me=null;social={inc:[],out:[],loans:[],res:undefined};fview=null;qrImg='';isAdmin=false;cedits=[];editsNoted=false;adm=null}
  ready=true;tab='week';sheet=null;render();
  const inv=u&&u.emailVerified&&sessionStorage.getItem('xiloAdd');if(inv){sessionStorage.removeItem('xiloAdd');openInvite(inv)}
  const bk=u&&u.emailVerified&&sessionStorage.getItem('xiloBook');if(bk){sessionStorage.removeItem('xiloBook');openShared(bk)}
  if(u&&u.emailVerified&&sessionStorage.getItem('xiloNotif')){sessionStorage.removeItem('xiloNotif');openNotif();render()}
  if(u&&u.emailVerified&&sessionStorage.getItem('xiloAdmin')){const v=sessionStorage.getItem('xiloAdmin');sessionStorage.removeItem('xiloAdmin');if(isAdmin)openAdmin(v==='home'?null:v)}}
