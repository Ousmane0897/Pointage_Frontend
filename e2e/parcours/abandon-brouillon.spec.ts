import { expect, test } from '@playwright/test';
import { attendreStock, capture360, COMPTES, compteurPieces, seConnecter, ecran } from '../outils/outils';
import { creerBonEntree } from './bons';

const ARTICLE = 'E2E-ABANDON';

test('brouillon abandonné ⇒ bandeau abandonné, aucun numéro consommé', async ({ page }) => {
  await seConnecter(page, COMPTES.superadmin);
  const compteurAvant = await compteurPieces('BE');

  await creerBonEntree(page, ARTICLE, 5);
  await ecran(page).getByTestId('bon-abandonner').click();
  await page.getByTestId('confirm-dialog-confirmer').click();

  await expect(ecran(page).getByTestId('piece-statut')).toHaveText('Abandonné');
  await expect(ecran(page).getByTestId('bandeau-abandon')).toBeVisible();
  await expect(ecran(page).getByTestId('piece-numero')).toHaveText(/^BROUILLON-/);
  await expect(ecran(page).getByTestId('bon-soumettre')).toHaveCount(0);
  await capture360(page, '30-bon-abandonne');

  expect(await compteurPieces('BE')).toBe(compteurAvant);
  await attendreStock(page, ARTICLE, 0);
});
