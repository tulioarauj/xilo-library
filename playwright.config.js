// Testes de ponta a ponta: o app (public/) contra Auth, Firestore, Functions e Storage emulados.
// Rodar com: npm run test:e2e (sobe os emuladores, o servidor do site e o Playwright). Veja docs/testes.md.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // No emulador, a primeira execução de cada Function sobe um processo novo (pode passar de 10 s)
  expect: { timeout: 20_000 },
  // Um por vez: todos os testes usam os mesmos emuladores (o catálogo é compartilhado)
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:5055',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'block', // o service worker do PWA não entra no meio dos testes
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node tests/e2e/server.mjs',
    url: 'http://127.0.0.1:5055/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
