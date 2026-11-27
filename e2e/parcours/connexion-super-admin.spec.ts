import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ROUTES, seConnecterParSuperAdminLogin } from '../outils/outils';

/**
 * Un compte limité connecté par /super-admin-login voit son menu (outillage.md §8 point 2 :
 * cette page ne chargeait pas les droits par module, la sidebar restait vide).
 */
test('compte limité connecté par /super-admin-login : son menu Stock est affiché, pas les autres', async ({ page }) => {
  await seConnecterParSuperAdminLogin(page, COMPTES.stock);
  await expect(page).toHaveURL(new RegExp(`${ROUTES.pageParDefaut}$`));

  await expect(page.getByTestId('menu-stock')).toBeVisible();
  for (const menu of ['menu-dashboard', 'menu-admin', 'menu-rh', 'menu-industrie', 'menu-terrain']) {
    await expect(page.getByTestId(menu), menu).toHaveCount(0);
  }
  await capture360(page, '70-super-admin-login-menu-stock');

  // Les droits chargés servent aussi au garde des routes : le Stock reste accessible.
  await page.goto(ROUTES.bonsEntree);
  await expect(page).toHaveURL(new RegExp(`${ROUTES.bonsEntree}$`));
});
