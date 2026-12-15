import { expect, test } from '@playwright/test';
import { capture360, choisirArticle, COMPTES, desactiverAvecMotif, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1e : une unité de matériel est liée à un article de la famille MATERIEL (obligatoire à la
 * création ; une unité reprise sans article est signalée). Retirer une unité du parc, c'est la
 * réformer (statut REFORME, motif), pas la mettre « hors service » (en panne).
 *
 * Jeu : 9104 (compte `qualite@…`, SAISIE sur le matériel Terrain), 9105 (E2E-ART-MAT
 * « Autolaveuse 50 L ») ; E2E-MAT-1 (9104) reste sans article.
 */

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.qualite);
});

test('une unité se crée depuis un article matériel, puis se réforme et revient au parc', async ({ page }) => {
  await page.goto(ROUTES.nouveauMateriel);
  const zone = ecran(page);
  await zone.locator('#materiel-code').fill('E2E-MAT-NEUF');
  await zone.locator('#materiel-nom').fill('Autolaveuse neuve');
  await zone.locator('button[type="submit"]').click();
  await expect(zone.getByText('L\'article du catalogue (famille matériel) est obligatoire.')).toBeVisible();

  await choisirArticle(zone, 'materiel-article', 'Autolaveuse', 'E2E-ART-MAT');
  await capture360(page, '1e-03-materiel-article');
  const [reponse] = await Promise.all([
    page.waitForResponse(r => /\/api\/terrain\/materiel$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST'),
    zone.locator('button[type="submit"]').click(),
  ]);
  expect(reponse.status()).toBe(201);
  expect(await reponse.json()).toMatchObject({ code: 'E2E-MAT-NEUF', articleId: 'e2e-article-materiel', statut: 'EN_SERVICE' });

  await page.goto(ROUTES.materiel);
  const ligne = ecran(page).locator('tr', { hasText: 'E2E-MAT-NEUF' });
  await expect(ligne).toHaveCount(1);
  await ligne.getByTestId('materiel-reformer').click();
  await desactiverAvecMotif(page, 'Châssis fissuré, irréparable');
  // Réformée : hors de la liste par défaut, retrouvée par le filtre REFORME (≠ Hors service)
  await expect(ligne).toHaveCount(0);
  await ecran(page).locator('#filtre-materiel-statutControl').selectOption('REFORME');
  await expect(ligne).toContainText('Réformé');
  await ligne.getByTestId('materiel-remettre-au-parc').click();
  await expect(ligne).toHaveCount(0);
  await ecran(page).locator('#filtre-materiel-statutControl').selectOption('EN_SERVICE');
  await expect(ligne.getByTestId('materiel-reformer')).toBeVisible();
});

test('une unité reprise sans article est signalée à la modification', async ({ page }) => {
  // E2E-MAT-1 (jeu 9104) : son groupe n'est tranché par aucun parcours
  await page.goto(`${ROUTES.materiel}/e2e-materiel-1`);
  await expect(ecran(page).getByTestId('materiel-sans-article')).toBeVisible();
});
