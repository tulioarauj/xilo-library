// Sandbox: o app inteiro rodando nos emuladores do Firebase, com um banco de exemplo que fica guardado entre uma rodada e outra.
// Serve para ensaiar migrações e correções em massa (cacheCovers, syncAllCopies, linkCopies...) antes de rodar em produção.
//
//   npm run sandbox          sobe Auth, Firestore, Functions e Storage emulados e o site em http://127.0.0.1:5055
//   npm run sandbox:reset    apaga o banco guardado (a próxima rodada começa do banco de exemplo)
//   npm run sandbox:ensaio -- cacheCovers "syncAllCopies?force=1"
//                            emuladores novos com o banco de exemplo, roda as funções e mostra o que mudou (tools/sandbox-run.mjs)
//
// Projeto "demo-xilo": projetos "demo-" só existem nos emuladores, então nada aqui alcança a produção,
// mesmo com uma chave de conta de serviço no computador. Veja docs/testes.md (Sandbox).
import { spawn } from 'node:child_process';
import { existsSync, rmSync, mkdirSync } from 'node:fs';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DATA = '.sandbox/dados';
const PROJECT = 'demo-xilo';
const PORT = +(process.env.PORT || 5055);

const cmd = process.argv[2] || 'start';
if (cmd === 'reset') {
  rmSync(ROOT + '.sandbox', { recursive: true, force: true });
  console.log('Banco do sandbox apagado. O próximo "npm run sandbox" começa do banco de exemplo.');
  process.exit(0);
}
if (!['start', 'ensaio'].includes(cmd)) { console.error('Uso: node tools/sandbox.mjs [start|reset|ensaio <função[?parâmetros]>...]'); process.exit(1); }

if (!existsSync(ROOT + 'functions/node_modules')) {
  console.error('Faltam as dependências das Functions: rode "npm ci --prefix functions" e tente de novo.');
  process.exit(1);
}

if (cmd === 'ensaio') ensaio(process.argv.slice(3));
else await start();

function ensaio(ops) {
  const bad = ops.find(o => !/^[A-Za-z0-9]+(\?[A-Za-z0-9=&_.-]*)?$/.test(o));
  if (!ops.length || bad) { console.error(bad ? 'Chamada inválida: ' + bad : 'Diga qual função rodar, ex.: npm run sandbox:ensaio -- cacheCovers'); process.exit(1); }
  const inner = ['node', 'tools/sandbox-run.mjs', ...ops.map(o => `'${o}'`)].join(' ');
  const p = spawn('npx', ['firebase', 'emulators:exec', '--only', 'auth,firestore,functions,storage', '--project', PROJECT, inner], { cwd: ROOT, stdio: 'inherit' });
  p.on('exit', code => process.exit(code ?? 1));
}

async function start() {
  const fresh = !existsSync(ROOT + DATA + '/firebase-export-metadata.json');
  mkdirSync(ROOT + DATA, { recursive: true });
  const args = ['firebase', 'emulators:start', '--only', 'auth,firestore,functions,storage', '--project', PROJECT, '--export-on-exit', DATA];
  if (!fresh) args.push('--import', DATA);

  const kids = [];
  const run = (c, a, env = {}) => { const p = spawn(c, a, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } }); kids.push(p); return p; };
  const emu = run('npx', args);
  run(process.execPath, ['tests/e2e/server.mjs'], { PORT: String(PORT), SANDBOX: '1' });

  // Ctrl+C chega a todos os processos do terminal; o Firebase CLI exporta o banco antes de sair
  let stopping = false;
  const stop = () => { if (stopping) return; stopping = true; console.log('\nGuardando o banco do sandbox em ' + DATA + '...'); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', () => { stop(); kids.forEach(k => k.kill('SIGINT')); });
  emu.on('exit', code => { kids.forEach(k => k.exitCode === null && k.kill()); process.exit(code ?? 0); });

  const portOpen = port => new Promise(ok => { const s = connect(port, '127.0.0.1'); s.on('connect', () => { s.end(); ok(true); }); s.on('error', () => ok(false)); });
  async function waitPorts(ports, ms = 180_000) {
    const t = Date.now();
    while (Date.now() - t < ms) {
      if ((await Promise.all(ports.map(portOpen))).every(Boolean)) return;
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error('Os emuladores não subiram a tempo');
  }

  try {
    await waitPorts([8080, 9099, 9199, 5001]);
    if (fresh) {
      console.log('\nBanco novo: gravando os dados de exemplo...');
      const { seedSandbox } = await import('./sandbox-seed.mjs');
      const out = await seedSandbox();
      console.log(`Dados de exemplo gravados: ${out.users} pessoas, ${out.catalog} registros no catálogo, ${out.books} livros nas bibliotecas.`);
    }
    const fn = n => `http://127.0.0.1:5001/${PROJECT}/us-central1/${n}`;
    console.log(`
  ┌ Sandbox do Xilo Lib (nada aqui toca a produção) ───────────────────────
  │ App:       http://127.0.0.1:${PORT}   (já ligado aos emuladores)
  │ Logins:    ana@sandbox.xilo (admin), bruno@sandbox.xilo, carla@sandbox.xilo
  │ Senha:     sandbox123
  │ Functions: curl "${fn('cacheCovers')}"
  │            curl "${fn('syncAllCopies')}?force=1"
  │ Ensaio:    node tools/sandbox-run.mjs cacheCovers  (roda e mostra o que mudou)
  │ Banco:     node tools/sandbox-run.mjs --ver catalog (lista uma coleção)
  │ Ctrl+C guarda o banco em ${DATA}; npm run sandbox:reset volta ao exemplo.
  └────────────────────────────────────────────────────────────────────────`);
  } catch (e) {
    console.error(e.message);
    kids.forEach(k => k.kill('SIGINT'));
  }
}
