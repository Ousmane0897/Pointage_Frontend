import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, seConnecter } from '../outils/outils';

/**
 * Seuils Stock lus sur le serveur (lot 1 / 1c, D7) : les écrans affichent les valeurs des
 * paramètres datés repris par la migration 0020 (valeurs d'avant 1c), et non plus des constantes
 * du front. Dormance 6 mois, horizon d'approvisionnement 3 mois, écart d'inventaire 5 %,
 * surconsommation 30 % ; la liste des plafonds se charge avec ses jauges.
 */
test('les écrans Stock lisent leurs seuils dans les paramètres du serveur', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);

  await page.goto('/admin/stock-v2/stocks-approvisionnement/tableau-bord');
  await expect(ecran(page).getByTestId('tbs-dormance')).toContainText('6 mois');
  await capture360(page, '80-tableau-bord-dormance');

  await page.goto('/admin/stock-v2/stocks-approvisionnement/approvisionnement');
  await expect(ecran(page).getByTestId('appro-n-mois')).toHaveValue('3');

  await page.goto('/admin/stock-v2/stocks-approvisionnement/inventaires/nouveau');
  await expect(ecran(page).getByTestId('inventaire-seuil-ecart')).toHaveValue('5');

  await page.goto('/admin/stock-v2/analyse-consommations/comparatif');
  await expect(ecran(page).getByTestId('comparatif-seuil')).toHaveValue('30');

  const plafonds = page.waitForResponse(r => r.url().includes('/api/stock/plafonds') && r.request().method() === 'GET');
  await page.goto('/admin/stock-v2/controle-mouvements/plafonds');
  expect((await plafonds).status()).toBe(200);
});
