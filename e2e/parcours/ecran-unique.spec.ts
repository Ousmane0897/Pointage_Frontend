import { expect, test } from '@playwright/test';
import { COMPTES, ROUTES, seConnecter } from '../outils/outils';

/**
 * Un écran de l'espace admin n'est rendu qu'une fois, donc n'appelle son API qu'une fois
 * (outillage.md §8 point 1 : une seconde sortie de routeur dans admin.component.html doublait
 * chaque écran et ses appels).
 */
test('un écran admin n\'appelle son API de liste qu\'une seule fois', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);

  let appels = 0;
  page.on('request', requete => {
    const url = new URL(requete.url());
    if (requete.method() === 'GET' && url.pathname.endsWith('/api/stock/produits')) appels++;
  });

  await page.goto(ROUTES.produits);
  await expect(page.getByTestId('produits-recherche')).toHaveCount(1);
  await page.waitForLoadState('networkidle');

  expect(appels, 'appels GET /api/stock/produits à l\'ouverture de la liste').toBe(1);
  await expect(page.getByTestId('contenu')).toHaveCount(1);
});
