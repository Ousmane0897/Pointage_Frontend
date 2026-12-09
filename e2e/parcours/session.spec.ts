import { expect, test } from '@playwright/test';
import { COMPTES, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1g, session (F2, F4) : jeton d'accès en mémoire, rafraîchissement par le cookie HttpOnly
 * `pointic_rt` (rotation, période de grâce de 30 s pour plusieurs onglets), fermeture après inactivité.
 */

test('le jeton d\'accès n\'est pas gardé dans le navigateur ; un rechargement reprend la session par le cookie', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  const stockage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stockage).not.toMatch(/eyJ[\w-]+\.[\w-]+\./); // aucun JWT stocké

  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/login/rafraichir')),
    page.goto(ROUTES.bonsEntree),
  ]);
  expect(reponse.status()).toBe(200);
  await expect(page).toHaveURL(new RegExp(`${ROUTES.bonsEntree}$`));
});

test('deux onglets rechargés en même temps restent connectés (période de grâce du rafraîchissement)', async ({ page, context }) => {
  await seConnecter(page, COMPTES.stock);
  const second = await context.newPage();
  await second.goto(ROUTES.bonsEntree);
  await expect(second).toHaveURL(new RegExp(`${ROUTES.bonsEntree}$`));

  // Les deux onglets présentent le même cookie : la seconde rotation tombe dans la grâce de 30 s.
  const statuts: number[] = [];
  const ecoute = (r: import('@playwright/test').Response) => {
    if (r.url().endsWith('/api/login/rafraichir')) statuts.push(r.status());
  };
  page.on('response', ecoute);
  second.on('response', ecoute);
  await Promise.all([page.reload(), second.reload()]);

  await expect(page).toHaveURL(/\/admin\//);
  await expect(second).toHaveURL(/\/admin\//);
  await expect.poll(() => statuts.length).toBeGreaterThanOrEqual(2);
  expect(statuts.every(s => s === 200), `statuts : ${statuts.join(', ')}`).toBe(true);
});

test('après 30 minutes sans activité, la session est fermée avec un message', async ({ page }) => {
  await page.clock.install();
  await seConnecter(page, COMPTES.stock);
  await expect(page).toHaveURL(/\/admin\//);

  // Vérification chaque minute contre l'horloge (InactiviteService) : on avance de 31 minutes.
  const deconnexion = page.waitForRequest(r => r.url().endsWith('/api/login/deconnexion'));
  await page.clock.fastForward('31:00');
  await deconnexion;

  await expect(page).not.toHaveURL(/\/admin\//);
  await expect(page.getByText('Session fermée après une période d\'inactivité.')).toBeVisible();

  // La session est révoquée côté serveur : revenir dans l'espace admin ne la reprend pas.
  await page.goto(ROUTES.bonsEntree);
  await expect(page).not.toHaveURL(new RegExp(`${ROUTES.bonsEntree}$`));
});
