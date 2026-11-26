import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ROUTES, seConnecter } from '../outils/outils';

test('compte limité au Stock : seul le menu Stock, une URL RH tapée à la main renvoie à la page par défaut', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  // Sans le droit « dashboard », la connexion aboutit sur la page par défaut.
  await expect(page).toHaveURL(new RegExp(`${ROUTES.pageParDefaut}$`));

  await expect(page.getByTestId('menu-stock')).toBeVisible();
  for (const menu of ['menu-dashboard', 'menu-admin', 'menu-rh', 'menu-industrie', 'menu-terrain']) {
    await expect(page.getByTestId(menu), menu).toHaveCount(0);
  }
  // « Congés » reste visible pour tout compte : c'est l'espace personnel (mes demandes).
  await capture360(page, '60-compte-stock-menu');

  await page.goto('/admin/rh/gestion-du-personnel/dossier-employe');
  await expect(page).toHaveURL(new RegExp(`${ROUTES.pageParDefaut}$`));

  // Le Stock, lui, reste accessible.
  await page.goto(ROUTES.bonsEntree);
  await expect(page).toHaveURL(new RegExp(`${ROUTES.bonsEntree}$`));
});
