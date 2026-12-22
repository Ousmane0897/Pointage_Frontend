import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1f : Finances › Fournisseurs. Mêmes règles que les clients : code `FRS-` du serveur,
 * NINEA unique (409 DOUBLON), désactivation motivée. Compte `finances` (jeu 9106).
 */

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.finances);
  await page.goto(ROUTES.fournisseurs);
});

test('un fournisseur créé reçoit un code FRS- ; un NINEA déjà pris est refusé', async ({ page }) => {
  const zone = ecran(page);
  await expect(zone.getByTestId('ecran-fournisseurs')).toBeVisible();
  await zone.getByTestId('tiers-nouveau').click();
  const panneau = zone.getByTestId('tiers-panneau');
  await panneau.getByTestId('tiers-saisie-raison-sociale').fill('Emballages parcours Delta');
  await panneau.getByTestId('tiers-enregistrer').click();
  await expect(panneau).toBeHidden();
  await zone.getByTestId('tiers-recherche').fill('parcours Delta');
  const ligne = zone.getByTestId('tiers-ligne').filter({ hasText: 'Emballages parcours Delta' });
  await expect(ligne.getByTestId('tiers-code')).toHaveText(/^FRS-\d{4,}$/);

  // Le NINEA de « Fournisseur essai Chimie » est déjà pris.
  await zone.getByTestId('tiers-nouveau').click();
  await panneau.getByTestId('tiers-saisie-raison-sociale').fill('Autre fournisseur parcours');
  await panneau.getByTestId('tiers-saisie-ninea').fill('E2E000000101');
  await panneau.getByTestId('tiers-enregistrer').click();
  await expect(panneau.getByTestId('tiers-erreur')).toContainText(/NINEA|déjà/i);
});

test('un fournisseur désactivé avec un motif reste consultable, puis se réactive', async ({ page }) => {
  const zone = ecran(page);
  await zone.getByTestId('tiers-nouveau').click();
  const panneau = zone.getByTestId('tiers-panneau');
  await panneau.getByTestId('tiers-saisie-raison-sociale').fill('Quincaillerie parcours Epsilon');
  await panneau.getByTestId('tiers-enregistrer').click();
  await expect(panneau).toBeHidden();

  await zone.getByTestId('tiers-recherche').fill('parcours Epsilon');
  const ligne = zone.getByTestId('tiers-ligne').filter({ hasText: 'Quincaillerie parcours Epsilon' });
  await ligne.getByTestId('tiers-desactiver').click();
  await page.getByTestId('desactivation-motif').fill('Plus aucun achat chez ce fournisseur');
  await page.getByTestId('desactivation-confirmer').click();
  await expect(page.getByTestId('desactivation-confirmer')).toBeHidden();
  await expect(ligne).toHaveCount(0);

  await zone.getByTestId('tiers-inactifs').check();
  await expect(ligne.getByTestId('tiers-inactif')).toBeVisible();
  await ligne.getByTestId('tiers-reactiver').click();
  await expect(ligne.getByTestId('tiers-inactif')).toHaveCount(0);
});
