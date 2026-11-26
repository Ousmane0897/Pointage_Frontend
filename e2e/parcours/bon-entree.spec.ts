import { expect, test } from '@playwright/test';
import { attendreStock, capture360, COMPTES, EXERCICE, seConnecter, ecran } from '../outils/outils';
import { creerBonEntree, soumettreEtValider } from './bons';

const ARTICLE = 'E2E-ENTREE';

test("bon d'entrée : brouillon, soumission, validation ⇒ numéro BE et stock augmenté", async ({ page }) => {
  await seConnecter(page, COMPTES.superadmin);
  await attendreStock(page, ARTICLE, 0);
  await capture360(page, '10-liste-produits');

  await creerBonEntree(page, ARTICLE, 25, '11-bon-entree-formulaire');
  await capture360(page, '12-bon-entree-brouillon');

  await soumettreEtValider(page);
  // Premier bon d'entrée validé de la base d'essai (remise à zéro à chaque lancement).
  await expect(ecran(page).getByTestId('piece-numero')).toHaveText(`BE-${EXERCICE}-0001`);
  await capture360(page, '13-bon-entree-effectif');

  await attendreStock(page, ARTICLE, 25);
});
