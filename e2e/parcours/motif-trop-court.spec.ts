import { expect, test } from '@playwright/test';
import { attendreStock, capture360, COMPTES, ecran, ouvrirFenetre, seConnecter } from '../outils/outils';
import { creerBonSortie, soumettreEtValider } from './bons';

const ARTICLE = 'E2E-ANNULATION';

test("motif d'annulation trop court ⇒ refusé à l'écran, pièce inchangée", async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await creerBonSortie(page, ARTICLE, 4);
  await soumettreEtValider(page);

  const motif = page.getByTestId('annulation-motif');
  await ouvrirFenetre(ecran(page).getByTestId('bon-annuler'), motif);
  await motif.fill('Trop   ');      // 4 caractères utiles une fois les espaces retirés
  await motif.blur();
  await expect(page.getByTestId('annulation-motif-erreur')).toContainText('10 caractères minimum');
  await expect(page.getByTestId('annulation-confirmer')).toBeDisabled();

  await motif.fill('123456789');    // 9 caractères : encore refusé
  await expect(page.getByTestId('annulation-confirmer')).toBeDisabled();
  await capture360(page, '40-motif-trop-court');

  await page.getByTestId('annulation-retour').click();
  await expect(page.getByTestId('annulation-motif')).toBeHidden();
  await expect(ecran(page).getByTestId('piece-statut')).toHaveText('Effectif');
  await expect(ecran(page).getByTestId('bandeau-annulation')).toHaveCount(0);
  await attendreStock(page, ARTICLE, 26);
});
