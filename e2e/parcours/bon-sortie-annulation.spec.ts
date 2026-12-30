import { expect, test } from '@playwright/test';
import { attendreStock, capture360, COMPTES, ecran, EXERCICE, ouvrirFenetre, seConnecter } from '../outils/outils';
import { creerBonSortie, soumettreEtValider } from './bons';

const ARTICLE = 'E2E-SORTIE';

test('bon de sortie : validation puis annulation motivée ⇒ bandeau annulé, stock rétabli', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await attendreStock(page, ARTICLE, 50);

  const fiche = await creerBonSortie(page, ARTICLE, 10, '20-bon-sortie-formulaire');
  await soumettreEtValider(page);
  await expect(ecran(page).getByTestId('piece-numero')).toHaveText(new RegExp(`^BS-${EXERCICE}-\\d{4,}$`));
  await attendreStock(page, ARTICLE, 40);

  await page.goto(fiche);
  await ouvrirFenetre(ecran(page).getByTestId('bon-annuler'), page.getByTestId('annulation-motif'));
  await page.getByTestId('annulation-motif').fill('Erreur de quantité constatée au contrôle');
  await capture360(page, '21-annulation-dialogue');
  await page.getByTestId('annulation-confirmer').click();

  await expect(ecran(page).getByTestId('piece-statut')).toHaveText('Annulé');
  await expect(ecran(page).getByTestId('bandeau-annulation')).toBeVisible();
  await expect(ecran(page).getByTestId('bandeau-annulation')).toContainText('Erreur de quantité constatée au contrôle');
  await expect(ecran(page).getByTestId('bon-annuler')).toHaveCount(0);
  await capture360(page, '22-bon-sortie-annule');

  await attendreStock(page, ARTICLE, 50);
});
