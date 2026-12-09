import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, EMAIL_RECRUE, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1g, écrans Comptes et Profils (CDC §13.1, D9).
 * - la Directrice crée un compte depuis une fiche du Personnel (identité jamais ressaisie) ;
 * - un ADMIN désigné ne peut pas attribuer DIRECTION (403 `RESERVE_DIRECTION`, message du serveur) ;
 * - la matrice des profils affiche les profils de départ.
 */

test('la Directrice crée un compte depuis une fiche du Personnel et lui attribue un profil', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.comptes);
  const vue = ecran(page);
  await expect(vue.getByTestId('ecran-comptes')).toBeVisible();

  await vue.getByTestId('comptes-nouveau').click();
  const creation = vue.getByTestId('creation-compte');
  await expect(creation).toBeVisible();

  const option = creation.getByTestId('creation-fiche').locator('option', { hasText: EMAIL_RECRUE });
  await expect(option).toHaveCount(1);
  await creation.getByTestId('creation-fiche').selectOption(await option.getAttribute('value') ?? '');
  await creation.getByTestId('creation-profil-E2E-LIMITE').check();
  await creation.getByTestId('creation-mot-de-passe').fill('Provisoire-e2e-1');
  await capture360(page, '80-creation-compte');

  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/parametres/comptes') && r.request().method() === 'POST'),
    creation.getByTestId('creation-valider').click(),
  ]);
  expect(reponse.status()).toBe(201);

  const ligne = vue.getByTestId(`compte-${EMAIL_RECRUE}`);
  await expect(ligne).toBeVisible();
  await expect(ligne.getByTestId('compte-profils')).toContainText('E2E-LIMITE');
  await expect(ligne.getByTestId('compte-etat')).toContainText('Actif');
});

test('un ADMIN désigné ne peut pas attribuer le profil DIRECTION : le refus du serveur est affiché', async ({ page }) => {
  await seConnecter(page, COMPTES.admin);
  await page.goto(ROUTES.comptes);
  const vue = ecran(page);

  await vue.getByTestId(`compte-${COMPTES.limite.email}`).getByTestId('compte-modifier').click();
  const edition = vue.getByTestId('edition-compte');
  await edition.getByTestId('edition-profil-DIRECTION').check();

  const [reponse] = await Promise.all([
    page.waitForResponse(r => /\/api\/parametres\/comptes\/[^/]+$/.test(r.url()) && r.request().method() === 'PUT'),
    edition.getByTestId('edition-enregistrer').click(),
  ]);
  expect(reponse.status()).toBe(403);
  expect(await reponse.text()).toContain('RESERVE_DIRECTION');
  await expect(edition.getByTestId('edition-erreur')).toBeVisible();

  // Rien n'a changé : le compte limité garde son seul profil.
  await page.reload();
  await expect(vue.getByTestId(`compte-${COMPTES.limite.email}`).getByTestId('compte-profils')).not.toContainText('DIRECTION');
});

test('la matrice des profils affiche les profils de départ et l\'aperçu du menu', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.profils);
  const vue = ecran(page);
  await expect(vue.getByTestId('profil-DIRECTION')).toBeVisible();
  await expect(vue.getByTestId('profil-ADMIN')).toBeVisible();
  await capture360(page, '81-matrice-profils');

  await vue.getByTestId('profil-E2E-LIMITE').getByTestId('profil-modifier').click();
  const apercu = vue.getByTestId('apercu-menu');
  await expect(apercu).toContainText('Catalogue');
  await expect(vue.getByTestId('sensible-PRIX_ACHAT')).not.toBeChecked();
});
