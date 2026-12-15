import { expect, test } from '@playwright/test';
import { capture360, COMPTES, desactiverAvecMotif, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1e : référentiel des magasins. Départ MAG-CENTRAL et MAG-ATELIER (0046) ; un magasin
 * déporté est sur un site client (et lui seul) ; un code est unique ; pas de suppression.
 */

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await page.goto(ROUTES.magasins);
});

test('les magasins de départ sont là ; un stock déporté exige son site', async ({ page }) => {
  const zone = ecran(page);
  await expect(zone.getByTestId('magasin-code').filter({ hasText: 'MAG-CENTRAL' })).toHaveCount(1);
  await expect(zone.getByTestId('magasin-code').filter({ hasText: 'MAG-ATELIER' })).toHaveCount(1);
  await expect(zone.getByText('Supprimer')).toHaveCount(0);

  await zone.getByTestId('magasin-nouveau').click();
  const panneau = zone.getByTestId('magasin-panneau');
  await panneau.getByTestId('magasin-saisie-code').fill('MAG-SITE-E2E');
  await panneau.getByTestId('magasin-saisie-libelle').fill('Stock déporté essai');
  await panneau.getByTestId('magasin-saisie-type').selectOption('DEPORTE');
  await expect(panneau.getByTestId('magasin-enregistrer')).toBeDisabled();
  const site = panneau.getByTestId('magasin-saisie-site');
  await expect(site.locator('option')).not.toHaveCount(1);
  await site.selectOption({ index: 1 });
  await capture360(page, '1e-02-magasin-deporte');
  await panneau.getByTestId('magasin-enregistrer').click();
  await expect(panneau).toBeHidden();

  const ligne = zone.getByTestId('magasin-ligne').filter({ hasText: 'MAG-SITE-E2E' });
  await expect(ligne).toHaveCount(1);
  await expect(ligne).toContainText('Stock déporté sur site');
});

test('un code déjà pris est refusé (409), le message du serveur est affiché', async ({ page }) => {
  const zone = ecran(page);
  await zone.getByTestId('magasin-nouveau').click();
  const panneau = zone.getByTestId('magasin-panneau');
  await panneau.getByTestId('magasin-saisie-code').fill('MAG-CENTRAL');
  await panneau.getByTestId('magasin-saisie-libelle').fill('Second central');
  await panneau.getByTestId('magasin-saisie-type').selectOption('CENTRAL');
  await panneau.getByTestId('magasin-enregistrer').click();
  await expect(panneau.getByTestId('magasin-erreur')).toContainText('déjà utilisé');
});

test('un magasin se désactive avec un motif, puis se réactive', async ({ page }) => {
  const zone = ecran(page);
  await zone.getByTestId('magasin-nouveau').click();
  const panneau = zone.getByTestId('magasin-panneau');
  await panneau.getByTestId('magasin-saisie-code').fill('MAG-TEMP-E2E');
  await panneau.getByTestId('magasin-saisie-libelle').fill('Dépôt provisoire');
  await panneau.getByTestId('magasin-saisie-type').selectOption('CENTRAL');
  await panneau.getByTestId('magasin-enregistrer').click();
  await expect(panneau).toBeHidden();

  const ligne = zone.getByTestId('magasin-ligne').filter({ hasText: 'MAG-TEMP-E2E' });
  await ligne.getByTestId('magasin-desactiver').click();
  await desactiverAvecMotif(page, 'Dépôt fermé à la fin du chantier');
  await expect(ligne).toHaveCount(0);

  await zone.getByTestId('magasins-inactifs').check();
  await expect(ligne.getByTestId('magasin-inactif')).toBeVisible();
  await ligne.getByTestId('magasin-reactiver').click();
  await expect(ligne.getByTestId('magasin-desactiver')).toBeVisible();
});
