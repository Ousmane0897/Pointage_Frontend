import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1d (dette de 1g) : une alerte Terrain escaladée jusqu'à la Direction générale se traite par
 * la Directrice (profil DIRECTION, SAISIE sur `terrain.alertes`, CDC §6.4). Alerte du jeu : absence
 * d'Aminata Fall à l'« Entrepôt essai », escaladée à « Essai Directrice ».
 */
test('la Directrice traite l\'alerte escaladée jusqu\'à elle', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.alertesTerrain);
  const ligne = ecran(page).getByTestId('alerte-ligne').filter({ hasText: 'Aminata Fall' });
  await expect(ligne).toHaveCount(1);
  await expect(ligne).toContainText('Essai Directrice');

  await ligne.getByTestId('alerte-traiter').click();
  await page.getByTestId('dialogue-commentaire').fill('Remplaçante envoyée sur le site');
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/terrain/alertes/e2e-alerte-direction/traiter')),
    page.getByTestId('dialogue-valider').click(),
  ]);
  expect(reponse.status()).toBe(200);
  await expect(ligne.getByTestId('alerte-traiter')).toBeDisabled();
});
