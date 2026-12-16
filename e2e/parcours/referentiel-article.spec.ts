import { expect, Page, test } from '@playwright/test';
import { capture360, choisirArticle, COMPTES, desactiverAvecMotif, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1e : le catalogue du Stock est le seul catalogue. Un article porte une famille (liste
 * `stock.famillesArticles`) et une nature (durée de vie obligatoire si DURABLE) ; il ne se supprime
 * pas, il se désactive, et pas tant qu'il est utilisé (409 ARTICLE_UTILISE). La Chimie et le Terrain
 * choisissent un article au lieu de ressaisir code, nom et unité.
 *
 * Jeu : 9102 (E2E-SORTIE, 50 en stock) et 9105 (E2E-ART-MP « Tensioactif essai », E2E-ART-PHY
 * « Désherbant essai », compte `articles@…`).
 */

/**
 * Recherche dans la liste des articles et attend sa réponse : la liste remplace son tableau par un
 * squelette pendant chaque chargement (`@if (loading)`), un clic donné avant serait perdu.
 */
async function rechercherProduit(page: Page, code: string): Promise<void> {
  await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === '/api/stock/produits'
      && new URL(r.url()).searchParams.get('q') === code && r.request().method() === 'GET'),
    ecran(page).getByTestId('produits-recherche').fill(code),
  ]);
  await expect(ecran(page).getByTestId(`produit-${code}`)).toHaveCount(1);
}

test('le Stock crée un article durable, le retrouve par sa famille, le désactive puis le réactive', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await page.goto(ROUTES.nouveauProduit);
  const zone = ecran(page);
  await zone.locator('#produit-code').fill('E2E-ART-NEUF');
  await zone.locator('#produit-libelle').fill('Aspirateur dorsal essai');
  await zone.getByTestId('produit-famille').selectOption('MATERIEL');
  // Matériel : durable d'office, la durée de vie devient obligatoire
  await expect(zone.getByTestId('produit-nature')).toHaveValue('DURABLE');
  await zone.getByTestId('produit-duree-vie').fill('36');
  await capture360(page, '1e-01-article-durable');
  const [reponse] = await Promise.all([
    page.waitForResponse(r => /\/api\/stock\/produits$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST'),
    zone.locator('button[type="submit"]').click(),
  ]);
  expect(reponse.status()).toBe(201);
  expect(await reponse.json()).toMatchObject({ code: 'E2E-ART-NEUF', famille: 'MATERIEL', nature: 'DURABLE', dureeVieMois: 36 });

  await page.goto(ROUTES.produits);
  await ecran(page).getByTestId('produits-filtre-famille').selectOption('MATERIEL');
  await rechercherProduit(page, 'E2E-ART-NEUF');
  const ligne = ecran(page).getByTestId('produit-E2E-ART-NEUF');
  await expect(ligne).toHaveCount(1);
  await expect(ligne.getByTestId('produit-famille')).toContainText('Matériel');
  await expect(ligne.getByText('Supprimer')).toHaveCount(0);

  await desactiverAvecMotif(page, 'Doublon saisi par erreur', ligne.getByTestId('produit-desactiver'));
  // La liste ne montre que les actifs par défaut : l'article désactivé n'y est plus
  await expect(ligne).toHaveCount(0);
  await ecran(page).getByTestId('produits-actifs-seulement').click();
  await expect(ligne.getByTestId('produit-reactiver')).toBeVisible();
  await ligne.getByTestId('produit-reactiver').click();
  await expect(ligne.getByTestId('produit-desactiver')).toBeVisible();
});

test('un article encore en stock ne se désactive pas (409 ARTICLE_UTILISE)', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await page.goto(ROUTES.produits);
  await rechercherProduit(page, 'E2E-SORTIE');
  const ligne = ecran(page).getByTestId('produit-E2E-SORTIE');
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/desactiver') && r.request().method() === 'POST'),
    desactiverAvecMotif(page, 'Article à retirer du catalogue', ligne.getByTestId('produit-desactiver')),
  ]);
  expect(reponse.status()).toBe(409);
  expect(await reponse.json()).toMatchObject({ error: 'ARTICLE_UTILISE' });
  await expect(page.locator('.toast-error')).toContainText('encore utilisé');
  await expect(ligne.getByTestId('produit-desactiver')).toBeVisible();
});

test('la Chimie crée sa fiche matière première depuis un article : code, nom et unité viennent de l\'article', async ({ page }) => {
  await seConnecter(page, COMPTES.articles);
  await page.goto(ROUTES.nouvelleMatiere);
  const zone = ecran(page);
  await choisirArticle(zone, 'mp-article', 'Tensioactif', 'E2E-ART-MP');
  await expect(zone.getByTestId('mp-identite-article')).toContainText('E2E-ART-MP');
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/production-chimie/stock-chimie/matieres-premieres')
      && r.request().method() === 'POST'),
    zone.locator('button[type="submit"]').click(),
  ]);
  expect(reponse.status()).toBe(201);
  const envoye = reponse.request().postData() ?? '';
  expect(envoye).not.toContain('"code"');
  expect(envoye).not.toContain('"nom"');
  expect(await reponse.json()).toMatchObject({ articleId: 'e2e-article-mp', code: 'E2E-ART-MP', nom: 'Tensioactif essai' });
});

test('le Terrain crée un produit phyto depuis un article consommable ; le nom commercial est son libellé', async ({ page }) => {
  await seConnecter(page, COMPTES.articles);
  await page.goto(ROUTES.produitsPhyto);
  const zone = ecran(page);
  await zone.getByRole('button', { name: 'Nouveau produit' }).click();
  await choisirArticle(zone, 'phyto-article', 'Désherbant', 'E2E-ART-PHY');
  await zone.locator('#phyto-numeroHomologation').fill('E2E-HOM-NEUF');
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/terrain/phytosanitaire/produits') && r.request().method() === 'POST'),
    zone.locator('button[type="submit"]').click(),
  ]);
  expect(reponse.status()).toBe(201);
  expect(await reponse.json()).toMatchObject({ articleId: 'e2e-article-phyto', nomCommercial: 'Désherbant essai' });
  const carte = zone.getByTestId('phyto-carte').filter({ hasText: 'E2E-HOM-NEUF' });
  await expect(carte).toHaveCount(1);
  await expect(carte).toContainText('Désherbant essai');
  await expect(carte.getByTestId('phyto-desactiver')).toBeVisible();
});
