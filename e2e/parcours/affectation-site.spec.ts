import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1d : une affectation désigne son site par l'identifiant du référentiel (liste
 * `/api/referentiels/sites`), le nom n'est qu'un affichage. Agent du jeu : Moussa Diop, affecté
 * au « Siège essai » ; on le passe à l'« Entrepôt essai ».
 */
test('la RH change le site d\'une affectation et le serveur enregistre son identifiant', async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
  await page.goto(`${ROUTES.modifierEmploye}/e2e-dossier-agent-1`);
  await ecran(page).getByRole('button', { name: 'Suivant' }).click();

  const site = ecran(page).getByTestId('affectation-site').first();
  await expect(site).toHaveValue('e2e-site-1');
  await expect(site.locator('option:checked')).toHaveText('Siège essai');
  await site.selectOption({ label: 'Entrepôt essai' });
  await capture360(page, '1d-12-affectation-site');

  for (let i = 0; i < 3; i++) {
    await ecran(page).getByRole('button', { name: 'Suivant' }).click();
  }
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/gestion-personnel/employes/e2e-dossier-agent-1')
      && r.request().method() === 'PUT'),
    ecran(page).locator('button[type="submit"]').click(),
  ]);
  expect(reponse.status()).toBe(200);
  const enregistre = await reponse.json() as { siteAffecte?: string; affectations: { siteId?: string; site?: string }[] };
  expect(enregistre.affectations).toHaveLength(1);
  expect(enregistre.affectations[0]).toMatchObject({ siteId: 'e2e-site-2', site: 'Entrepôt essai' });
  expect(enregistre.siteAffecte).toBe('Entrepôt essai');
});
