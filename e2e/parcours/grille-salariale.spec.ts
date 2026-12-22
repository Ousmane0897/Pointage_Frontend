import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1f : grille des salaires datée. La rémunération ne change que par une version datée au
 * 1er d'un mois (motif) ; une version future s'annule, une version en vigueur jamais ; une grille
 * encore rattachée à un employé actif ne se désactive pas (409 GRILLE_UTILISEE). Compte `rh`
 * (Responsable RH, SALAIRES) ; jeu 9106 : E2E-GRILLE (en vigueur + revalorisation au mois prochain),
 * E2E-GRILLE-REPRISE (employé E2E-P01 rattaché).
 */

function mois(decalage: number): { saisie: string; affichage: string } {
  const d = new Date();
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + decalage, 1));
  const a = m.getUTCFullYear();
  const mm = String(m.getUTCMonth() + 1).padStart(2, '0');
  return { saisie: `${a}-${mm}`, affichage: `01/${mm}/${a}` };
}

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
  await page.goto(ROUTES.grilleSalariale);
});

async function ouvrirGrille(page: import('@playwright/test').Page, code: string): Promise<void> {
  const ligne = ecran(page).getByTestId('grille-ligne').filter({ has: page.getByTestId('grille-code').getByText(code, { exact: true }) });
  await expect(ligne).toHaveCount(1);
  await ligne.getByTestId('grille-modifier').click();
  await expect(ecran(page).getByTestId('grille-versions')).toBeVisible();
}

test('la revalorisation programmée s\'annule avec un motif ; la version en vigueur ne s\'annule pas', async ({ page }) => {
  await ouvrirGrille(page, 'E2E-GRILLE');
  const zone = ecran(page);
  const programmee = zone.getByTestId('grille-version').filter({ hasText: mois(1).affichage });
  await expect(programmee.getByTestId('grille-version-etat')).toHaveText('Programmée');
  const enVigueur = zone.getByTestId('grille-version').filter({ has: page.getByTestId('grille-version-etat').getByText('En vigueur') });
  await expect(enVigueur.getByTestId('grille-annuler-version')).toHaveCount(0);

  await programmee.getByTestId('grille-annuler-version').click();
  await page.getByTestId('desactivation-motif').fill('Revalorisation reportée au budget suivant');
  await page.getByTestId('desactivation-confirmer').click();
  await expect(programmee.getByTestId('grille-version-etat')).toHaveText('Annulée');
});

test('une nouvelle version se programme au 1er d\'un mois futur, avec un motif', async ({ page }) => {
  await ouvrirGrille(page, 'E2E-GRILLE');
  const zone = ecran(page);
  await expect(zone.getByTestId('grille-remuneration').locator('#formulaire-categorie-salaire-base')).toBeDisabled();
  await zone.getByTestId('grille-preparer-version').click();
  await zone.locator('#formulaire-categorie-salaire-base').fill('172000');
  await zone.getByTestId('grille-version-mois').fill(mois(3).saisie);
  await zone.getByTestId('grille-version-motif').fill('Revalorisation négociée');
  await zone.getByTestId('grille-programmer-version').click();

  const nouvelle = zone.getByTestId('grille-version').filter({ hasText: mois(3).affichage });
  await expect(nouvelle.getByTestId('grille-version-etat')).toHaveText('Programmée');
  await expect(nouvelle).toContainText('172');
});

test('une grille encore rattachée à un employé actif ne se désactive pas (409 GRILLE_UTILISEE)', async ({ page }) => {
  const ligne = ecran(page).getByTestId('grille-ligne').filter({ hasText: 'E2E-GRILLE-REPRISE' });
  await ligne.getByTestId('grille-desactiver').click();
  await page.getByTestId('desactivation-motif').fill('Grille de reprise à retirer');
  await page.getByTestId('desactivation-confirmer').click();
  await expect(page.locator('.toast-error')).toContainText('encore utilisée');
  await expect(ligne.getByTestId('grille-etat')).toHaveText(/Active/);
});
