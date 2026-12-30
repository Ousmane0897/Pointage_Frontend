import { expect, Page, test } from '@playwright/test';
import { capture360, COMPTES, ecran, ouvrirFenetre, ROUTES, seConnecter } from '../outils/outils';

/**
 * Écran « Seuils et listes » (Paramètres et accès, lot 1 / 1c, D7). Réservé au super-admin
 * jusqu'au droit `parametres.seuils` (1g).
 */
const ECRAN = '/admin/parametres/seuils-et-listes';
const CLE = 'stock.analyse.seuilSurconsommationPct';

function jour(decalage: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + decalage);
  return d.toISOString().substring(0, 10);
}

async function ouvrirStock(page: Page): Promise<void> {
  await seConnecter(page, COMPTES.directrice);
  await page.getByTestId('menu-seuils-et-listes').click();
  await expect(page).toHaveURL(new RegExp(`${ECRAN}$`));
  await expect(ecran(page).getByTestId(`parametre-${CLE}`)).toBeVisible();
}

test('programmer une valeur future, la voir, puis l\'annuler avec un motif', async ({ page }) => {
  await ouvrirStock(page);
  const ligne = ecran(page).getByTestId(`parametre-${CLE}`);
  await expect(ligne.getByTestId('parametre-valeur')).toContainText('30');
  await capture360(page, '90-seuils-et-listes');

  const panneau = page.getByTestId('panneau-programmation');
  await ouvrirFenetre(ligne.getByTestId('parametre-programmer'), panneau);
  await panneau.getByTestId('panneau-valeur').fill('35');
  await panneau.getByTestId('panneau-date').fill(jour(1));
  await panneau.getByTestId('panneau-motif').fill('Seuil relevé à la demande de la Direction');
  await panneau.getByTestId('panneau-valider').click();
  await expect(panneau).toBeHidden();

  const future = ligne.getByTestId('parametre-future');
  await expect(future).toContainText('35');
  await expect(ligne.getByTestId('parametre-valeur')).toContainText('30'); // rien ne change aujourd'hui

  await ouvrirFenetre(future.getByTestId('parametre-annuler-future'), panneau);
  await panneau.getByTestId('panneau-motif').fill('Décision reportée au prochain budget');
  await panneau.getByTestId('panneau-valider').click();
  await expect(ligne.getByTestId('parametre-future')).toHaveCount(0);
});

test('une date d\'effet passée est refusée', async ({ page }) => {
  await ouvrirStock(page);
  const panneau = page.getByTestId('panneau-programmation');
  await ouvrirFenetre(ecran(page).getByTestId(`parametre-${CLE}`).getByTestId('parametre-programmer'), panneau);
  await expect(panneau.getByTestId('panneau-date')).toHaveAttribute('min', jour(0));

  await panneau.getByTestId('panneau-valeur').fill('40');
  await panneau.getByTestId('panneau-date').fill(jour(-1));
  await panneau.getByTestId('panneau-motif').fill('Correction rétroactive demandée');
  await panneau.getByTestId('panneau-valider').click();
  await expect(panneau.getByTestId('panneau-erreur')).toContainText('passée');

  await page.keyboard.press('Escape');
  await expect(panneau).toBeHidden();
  await expect(ecran(page).getByTestId(`parametre-${CLE}`).getByTestId('parametre-future')).toHaveCount(0);
});

test('ajouter un élément à une liste de choix', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ECRAN);
  await ecran(page).getByTestId('seuils-onglet-listes').click();
  await ecran(page).getByTestId('liste-choix-select').selectOption('entreprise.modesPaiement');
  await expect(ecran(page).getByTestId('liste-element-WAVE')).toBeVisible();

  await ecran(page).getByTestId('liste-ajout-code').fill('CHEQUE');
  await ecran(page).getByTestId('liste-ajout-libelle').fill('Chèque');
  await ecran(page).getByTestId('liste-ajout-valider').click();
  await expect(ecran(page).getByTestId('liste-element-CHEQUE')).toContainText('Chèque');
  await capture360(page, '91-listes-de-choix');
});

test('un compte Stock n\'a ni le menu ni l\'écran', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await expect(page.getByTestId('menu-stock')).toBeVisible();
  await expect(page.getByTestId('menu-seuils-et-listes')).toHaveCount(0);
  await page.goto(ECRAN);
  await expect(page).toHaveURL(new RegExp(`${ROUTES.pageParDefaut}$`));
});
