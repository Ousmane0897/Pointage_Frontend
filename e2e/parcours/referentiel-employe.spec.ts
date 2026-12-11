import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1d : le référentiel employé (`/api/referentiels/employes`) sert les autres modules par
 * une projection d'identité. Téléphone et e-mail (règle COORDONNEES) ne partent pas du serveur
 * pour un compte Stock ; la RH les voit. Agent du jeu : Moussa Diop, E2E-A01.
 */
interface Identite { matricule?: string; telephone?: string | null; email?: string | null; _masques?: string[] }

async function rechercherDepuisUnBon(page: import('@playwright/test').Page): Promise<Identite | undefined> {
  await page.goto(`${ROUTES.bonsEntree}/nouveau`);
  const champ = ecran(page).getByTestId('selecteur-employe-recherche');
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/referentiels/employes') && r.request().method() === 'GET'
      && r.status() === 200),
    champ.pressSequentially('Diop'),
  ]);
  await expect(ecran(page).getByTestId('selecteur-employe-resultat').filter({ hasText: 'E2E-A01' })).toBeVisible();
  const corps = await reponse.json() as { content?: Identite[] };
  return (corps.content ?? []).find(e => e.matricule === 'E2E-A01');
}

test('le magasinier trouve un employé dans le référentiel, sans ses coordonnées', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  const agent = await rechercherDepuisUnBon(page);
  expect(agent).toBeDefined();
  expect(agent?.telephone ?? null).toBeNull();
  expect(agent?.email ?? null).toBeNull();
  expect(agent?._masques).toEqual(expect.arrayContaining(['telephone', 'email']));
});

test('la RH voit les coordonnées sur la fiche', async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
  await page.goto(`${ROUTES.ficheEmploye}/e2e-dossier-agent-1`);
  await expect(ecran(page)).toContainText('moussa.diop@e2e.pointic.test');
  await expect(ecran(page).getByTestId('champ-masque')).toHaveCount(0);
});
