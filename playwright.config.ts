import { defineConfig, devices } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const env = require('./e2e/outils/environnement.cjs');

/**
 * Essais de bout en bout sur l'application complète : backend Spring (profil e2e, port 8089,
 * base cleanic_e2e) + front Angular (configuration e2e, http://127.0.0.1:4300).
 * À lancer par `npm run e2e`, qui remet la base à zéro d'abord (voir docs/tests/e2e.md).
 */
const reglages = env.chargerEnvironnement();
const windows = process.platform === 'win32';

// Secret JWT jetable, propre à ce lancement : jamais écrit nulle part.
process.env['E2E_JWT_SECRET'] ??= randomBytes(48).toString('hex');

export default defineConfig({
  testDir: './e2e/parcours',
  outputDir: './e2e-resultats/artefacts',
  fullyParallel: false,
  // Un seul navigateur à la fois : les parcours partagent les compteurs de numérotation.
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: './e2e-resultats/rapport', open: 'never' }],
  ],
  use: {
    baseURL: reglages.urlFront,
    locale: 'fr-FR',
    timezoneId: 'Africa/Dakar',
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    // Front d'abord : sa compilation (≈ 2 min) ne se dispute pas la machine avec celle de Gradle.
    {
      name: 'front',
      // Build e2e construit par le lanceur, servi en statique (poste de 8 Go : ng serve + backend +
      // MongoDB ne tiennent pas ensemble). Un `npm run e2e:serve` déjà lancé sur 4300 est réutilisé.
      command: 'node e2e/outils/serveur-front.mjs',
      url: reglages.urlFront,
      reuseExistingServer: true,
      timeout: 300_000,
      stdout: process.env['E2E_JOURNAL_SERVEURS'] ? 'pipe' : 'ignore',
      stderr: 'pipe',
    },
    {
      name: 'backend',
      // Jar construit par le lanceur (npm run e2e) : pas de démon Gradle pendant les essais, tas
      // limité (poste de 8 Go). Sans lanceur, repli sur bootRun. Chemins entre guillemets (espaces).
      command: process.env['E2E_BACKEND_JAR']
        ? `java -Xmx640m -XX:+UseSerialGC -jar "${process.env['E2E_BACKEND_JAR']}" --spring.profiles.active=e2e`
        : `"${path.join(reglages.backendDir, windows ? 'gradlew.bat' : 'gradlew')}" bootRun --no-daemon --args=--spring.profiles.active=e2e`,
      cwd: reglages.backendDir,
      // GET sans jeton sur une route protégée : 401 dès que le serveur écoute.
      url: `${reglages.urlBackend}/api/login`,
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: process.env['E2E_JOURNAL_SERVEURS'] ? 'pipe' : 'ignore',
      stderr: 'pipe',
      env: {
        ...(process.env as Record<string, string>),
        JWT_SECRET: process.env['E2E_JWT_SECRET']!,
        GOOGLE_MAPS_API_KEY: 'e2e-sans-cle',
        // Pas de super-admin « réel » dans la base d'essai, ni d'identifiants SMTP.
        SUPERADMIN_INITIAL_PASSWORD: '',
        MAIL_USERNAME: '',
        MAIL_PASSWORD: '',
        APP_FRONTEND_BASE_URL: reglages.urlFront,
      },
    },
  ],
});
