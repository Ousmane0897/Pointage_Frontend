import { expect, test } from '@playwright/test';
import { COMPTES, desactiverAvecMotif, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1f : Commercial › Clients. Une fiche par client, code `CLI-` attribué par le serveur,
 * raison sociale et NINEA uniques (409 DOUBLON), pas de suppression : désactivation motivée en TOUT.
 * Compte `commercial` (jeu 9106).
 */

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.commercial);
  await page.goto(ROUTES.clients);
});

test('un client créé reçoit un code CLI- du serveur et se retrouve par la recherche', async ({ page }) => {
  const zone = ecran(page);
  await expect(zone.getByTestId('ecran-clients')).toBeVisible();
  await zone.getByTestId('tiers-nouveau').click();
  const panneau = zone.getByTestId('tiers-panneau');
  await panneau.getByTestId('tiers-saisie-raison-sociale').fill('Résidence parcours Gamma');
  await panneau.getByTestId('tiers-saisie-ville').fill('Thiès');
  await panneau.getByTestId('tiers-enregistrer').click();
  await expect(panneau).toBeHidden();

  await zone.getByTestId('tiers-recherche').fill('parcours Gamma');
  const ligne = zone.getByTestId('tiers-ligne').filter({ hasText: 'Résidence parcours Gamma' });
  await expect(ligne).toHaveCount(1);
  await expect(ligne.getByTestId('tiers-code')).toHaveText(/^CLI-\d{4,}$/);
});

test('une raison sociale déjà prise (casse et accents ignorés) est refusée : 409 DOUBLON', async ({ page }) => {
  const zone = ecran(page);
  await zone.getByTestId('tiers-nouveau').click();
  const panneau = zone.getByTestId('tiers-panneau');
  await panneau.getByTestId('tiers-saisie-raison-sociale').fill('CLIENT ESSAI  alpha');
  await panneau.getByTestId('tiers-enregistrer').click();
  await expect(panneau.getByTestId('tiers-erreur')).toBeVisible();
  await expect(panneau.getByTestId('tiers-erreur')).toContainText(/existe déjà|déjà/i);
});

test('un prospect se désactive avec un motif, puis se réactive ; jamais supprimé', async ({ page }) => {
  const zone = ecran(page);
  await zone.getByTestId('tiers-recherche').fill('Bêta');
  const ligne = zone.getByTestId('tiers-ligne').filter({ hasText: 'Prospect essai Bêta' });
  await expect(ligne).toHaveCount(1);
  await desactiverAvecMotif(page, 'Prospect abandonné après relance', ligne.getByTestId('tiers-desactiver'));

  await zone.getByTestId('tiers-inactifs').check();
  await expect(ligne.getByTestId('tiers-inactif')).toBeVisible();
  await ligne.getByTestId('tiers-reactiver').click();
  await expect(ligne.getByTestId('tiers-inactif')).toHaveCount(0);
});
