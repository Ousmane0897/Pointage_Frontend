import { expect, test } from '@playwright/test';
import { attendreStock, capture360, choisirDansSelecteur, COMPTES, EXERCICE, ROUTES, seConnecter, ecran } from '../outils/outils';

const ARTICLE = 'E2E-INVENTAIRE';

test('inventaire : planifier, compter, valider, clôturer ⇒ écart appliqué au stock', async ({ page }) => {
  await seConnecter(page, COMPTES.superadmin);
  await attendreStock(page, ARTICLE, 20);

  // Planification : sélection d'un seul article, propre à ce parcours.
  await page.goto(`${ROUTES.inventaires}/nouveau`);
  await ecran(page).getByTestId('inventaire-libelle').fill('Inventaire tournant E2E');
  await ecran(page).getByTestId('inventaire-perimetre-SELECTION').click();
  await choisirDansSelecteur(ecran(page).getByTestId('inventaire-ajout-produit'), ARTICLE, ARTICLE);
  await capture360(page, '50-inventaire-planification');
  await ecran(page).getByTestId('inventaire-enregistrer').click();
  await expect(page).toHaveURL(new RegExp(`${ROUTES.inventaires}/[0-9a-f]{24}$`));
  await expect(ecran(page).getByTestId('piece-numero')).toHaveText(/^BROUILLON-/);

  // Comptage : 17 trouvés pour 20 théoriques (écart −3, justifié).
  await ecran(page).getByTestId('inventaire-demarrer-comptage').click();
  const ligne = ecran(page).getByTestId(`inventaire-ligne-${ARTICLE}`);
  await expect(ligne.getByTestId('inventaire-qte-physique')).toBeEditable();
  await ligne.getByTestId('inventaire-qte-physique').fill('17');
  await ligne.getByTestId('inventaire-justification').fill('Trois unités endommagées mises au rebut');
  await capture360(page, '51-inventaire-comptage');

  // Validation, puis clôture.
  await ecran(page).getByTestId('inventaire-soumettre-validation').click();
  await expect(ecran(page).getByTestId('inventaire-cloturer')).toBeVisible();
  await ecran(page).getByTestId('inventaire-cloturer').click();
  await page.getByTestId('confirm-dialog-confirmer').click();
  await expect(ecran(page).getByTestId('inventaire-cloture')).toBeVisible();
  await expect(ecran(page).getByTestId('piece-numero')).toHaveText(new RegExp(`^INV-${EXERCICE}-\\d{4,}$`));
  await capture360(page, '52-inventaire-cloture');

  await attendreStock(page, ARTICLE, 17);
});
