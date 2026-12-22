import { expect, test } from '@playwright/test';
import { choisirDansSelecteur, COMPTES, ecran, EXERCICE, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1f : contrat client, pièce `CTR`. Brouillon sans numéro, numéro `CTR-AAAA-NNNN` attribué
 * à la validation (VALIDATION `commercial.contrats`) ; montant mensuel HT réservé à CA_SITES.
 * Jeu 9106 : un brouillon de « Client essai Alpha » sur le site E2E-S1.
 */

test('le Responsable Commercial valide le brouillon : numéro CTR- ; le montant lui reste masqué', async ({ page }) => {
  await seConnecter(page, COMPTES.commercial);
  await page.goto(ROUTES.contratsClients);
  const zone = ecran(page);
  const ligne = zone.getByTestId('contrat-ligne').filter({ hasText: 'Client essai Alpha' }).filter({ hasText: 'BROUILLON-' });
  await expect(ligne).toHaveCount(1);
  await ligne.click();
  const panneau = zone.getByTestId('contrat-panneau');
  await expect(panneau.getByTestId('contrat-montant-masque')).toBeVisible();
  await expect(panneau.getByTestId('contrat-saisie-montant')).toHaveCount(0);
  await expect(panneau.getByTestId('contrat-site')).toHaveCount(1);

  await panneau.getByTestId('contrat-valider').click();
  await expect(panneau.getByTestId('contrat-panneau-statut')).toHaveText('En cours');
  await expect(panneau.getByTestId('contrat-panneau-titre')).toContainText(new RegExp(`CTR-${EXERCICE}-\\d{4}`));
});

test('la Directrice (CA_SITES) saisit le montant d\'un nouveau contrat, puis abandonne le brouillon', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.contratsClients);
  const zone = ecran(page);
  await zone.getByTestId('contrat-nouveau').click();
  const panneau = zone.getByTestId('contrat-panneau');
  await choisirDansSelecteur(panneau.getByTestId('selecteur-client'), 'Bêta', 'Prospect essai Bêta');
  await panneau.getByTestId('contrat-saisie-montant').fill('450000');
  await panneau.getByTestId('contrat-saisie-prestations').fill('Entretien des parties communes');
  await panneau.getByTestId('contrat-enregistrer').click();
  await expect(panneau.getByTestId('contrat-panneau-statut')).toHaveText('Brouillon');
  await expect(panneau.getByTestId('contrat-saisie-montant')).toHaveValue('450000');

  await panneau.getByTestId('contrat-abandonner').click();
  await expect(panneau.getByTestId('contrat-panneau-statut')).toHaveText('Abandonné');
});
