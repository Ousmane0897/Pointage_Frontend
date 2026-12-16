import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1e : « Cas à trancher » du catalogue. Les cas sont ouverts par les migrations rejouées
 * au démarrage (jeu 9105) ; chaque décision est motivée puis appliquée par le serveur, qui rejoue
 * la migration. Jamais de rattachement deviné ; IGNORER refusé pour la MP, le phyto et le parc.
 */

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await page.goto(ROUTES.casATrancherArticles);
});

test('le reclassement proposé du « Bidon 20 L vide » est appliqué : famille Emballages', async ({ page }) => {
  const zone = ecran(page);
  const ligne = zone.getByTestId('cas-article-ligne').filter({ hasText: 'Bidon 20 L vide' });
  await expect(ligne.getByTestId('cas-article-motif')).toContainText('Reclassement proposé');
  await ligne.getByTestId('cas-article-decider').click();
  const panneau = zone.getByTestId('cas-article-panneau');
  await expect(panneau.getByTestId('cas-article-famille')).toHaveValue('EMBALLAGES');
  await panneau.getByTestId('cas-article-motif-decision').fill('Un bidon vide est un emballage');
  await panneau.getByTestId('cas-article-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ligne).toHaveCount(0);

  await page.goto(ROUTES.produits);
  await ecran(page).getByTestId('produits-recherche').fill('E2E-BIDON');
  await expect(ecran(page).getByTestId('produit-E2E-BIDON').getByTestId('produit-famille')).toContainText('Emballages');
});

test('l\'unité posée par défaut au phyto repris se corrige en KG', async ({ page }) => {
  const zone = ecran(page);
  await zone.getByTestId('cas-article-nature-ARTICLE_PHYTO').click();
  const ligne = zone.getByTestId('cas-article-ligne').filter({ hasText: 'PHY-E2E-HOM-1' });
  await expect(ligne.getByTestId('cas-article-motif')).toContainText('Unité posée par défaut');
  await ligne.getByTestId('cas-article-decider').click();
  const panneau = zone.getByTestId('cas-article-panneau');
  await expect(panneau.getByTestId('cas-article-action-IGNORER')).toHaveCount(0);
  await expect(panneau.getByTestId('cas-article-unite')).toHaveValue('L');
  await panneau.getByTestId('cas-article-unite').selectOption('KG');
  await panneau.getByTestId('cas-article-motif-decision').fill('Granulés vendus au kilo, fiche fournisseur');
  await capture360(page, '1e-04-cas-unite-phyto');
  await panneau.getByTestId('cas-article-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ligne).toHaveCount(0);

  await zone.getByTestId('cas-article-traites').check();
  await expect(zone.getByTestId('cas-article-ligne').filter({ hasText: 'PHY-E2E-HOM-1' })).toContainText('Confirmer l’unité → KG');
});

test('le groupe « Monobrosse essai » du parc reçoit un article créé pour lui ; IGNORER n\'est pas offert', async ({ page }) => {
  const zone = ecran(page);
  await zone.getByTestId('cas-article-nature-ARTICLE_MATERIEL').click();
  const ligne = zone.getByTestId('cas-article-ligne').filter({ hasText: 'Monobrosse essai' });
  await expect(ligne).toHaveCount(1);
  await expect(ligne).toContainText('E2E-MONO-1');
  await ligne.getByTestId('cas-article-decider').click();
  const panneau = zone.getByTestId('cas-article-panneau');
  await expect(panneau.getByTestId('cas-article-action-IGNORER')).toHaveCount(0);
  await panneau.getByTestId('cas-article-action-CREER').check();
  await panneau.getByTestId('cas-article-motif-decision').fill('Deux monobrosses du même modèle');
  await panneau.getByTestId('cas-article-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ligne).toHaveCount(0);
});
