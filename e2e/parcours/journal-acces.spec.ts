import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter, URL_BACKEND } from '../outils/outils';

/**
 * Lot 1 / 1g, journal des accès (lecture seule, `parametres.journaux`) : une connexion échouée y
 * figure ; un compte sans le droit n'a ni l'entrée de menu ni l'écran.
 */

test('une connexion échouée apparaît au journal des accès de la Directrice', async ({ page, request }) => {
  // Échec volontaire, par l'API (un seul essai : le verrouillage est à 3 en 15 min).
  const echec = await request.post(`${URL_BACKEND}/api/login`, { data: { email: COMPTES.limite.email, password: 'mauvais-mot-de-passe' } });
  expect(echec.status()).toBe(401);

  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.journalAcces);
  const vue = ecran(page);
  await vue.getByTestId('journal-type').selectOption('CONNEXION_ECHOUEE');
  await vue.getByTestId('journal-rechercher').click();

  // L'identifiant saisi est conservé masqué (JournalAcces.masquer) : jamais l'adresse en clair.
  const masque = 'l*****@e2e.pointic.test';
  const ligne = vue.getByTestId('journal-ligne').filter({ hasText: masque }).first();
  await expect(ligne).toBeVisible();
  await expect(ligne).toContainText('Connexion échouée');
  await expect(vue.getByTestId('journal-ligne').filter({ hasText: COMPTES.limite.email })).toHaveCount(0);
});

test('sans le droit parametres.journaux, ni menu ni écran du journal', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await expect(page.getByTestId('menu-journal-acces')).toHaveCount(0);
  await page.goto(ROUTES.journalAcces);
  await expect(page).toHaveURL(new RegExp(`${ROUTES.pageParDefaut}$`));
});
