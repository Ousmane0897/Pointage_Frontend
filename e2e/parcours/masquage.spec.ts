import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1g, masquage des champs sensibles (B6, F6) : sans le droit PRIX_ACHAT, le serveur renvoie
 * le prix d'achat à `null` et le liste dans `_masques` ; l'écran affiche « — masqué ».
 * Article du jeu de départ : E2E-SORTIE, prix unitaire 1 000 FCFA (`E2eStockSeed`).
 */
const CODE = 'E2E-SORTIE';

async function ligneProduit(page: import('@playwright/test').Page) {
  await page.goto(ROUTES.produits);
  await ecran(page).getByTestId('produits-recherche').fill(CODE);
  const ligne = ecran(page).getByTestId(`produit-${CODE}`);
  await expect(ligne).toHaveCount(1);
  return ligne;
}

test('sans PRIX_ACHAT, le prix d\'achat du catalogue est affiché « — masqué » et ne part pas du serveur', async ({ page }) => {
  await seConnecter(page, COMPTES.limite);

  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/stock/produits') && r.request().method() === 'GET'
      && r.status() === 200 && r.url().includes(CODE)),
    ligneProduit(page),
  ]);
  // Le serveur ne livre pas la valeur : le masquage n'est pas un simple affichage.
  const corps = await reponse.json() as { content?: { code: string; prixUnitaire: unknown; _masques?: string[] }[] };
  const produit = (corps.content ?? []).find(p => p.code === CODE);
  expect(produit?.prixUnitaire ?? null).toBeNull();
  expect(produit?._masques).toContain('prixUnitaire');

  const ligne = ecran(page).getByTestId(`produit-${CODE}`);
  await expect(ligne.getByTestId('champ-masque')).toHaveText(/masqué/);
  await expect(ligne).not.toContainText(/1\s?000\s?FCFA/);
  await capture360(page, '82-prix-masque');
});

test('avec PRIX_ACHAT (Directrice), le prix d\'achat est affiché', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  const ligne = await ligneProduit(page);
  await expect(ligne.getByTestId('champ-masque')).toHaveCount(0);
  await expect(ligne).toContainText(/1\s?000\s?FCFA/);
});
