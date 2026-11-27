import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ROUTES, seConnecter } from '../outils/outils';

test('connexion super-admin puis déconnexion', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('accueil-admin').click();
  await expect(page.getByTestId('connexion-valider')).toBeDisabled();
  await capture360(page, '01-connexion');

  await seConnecter(page, COMPTES.superadmin);
  await expect(page).toHaveURL(new RegExp(`${ROUTES.dashboard}$`));
  await expect(page.getByTestId('menu-stock')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeTruthy();
  await capture360(page, '02-tableau-de-bord');

  await page.getByTestId('deconnexion').click();
  await expect(page).toHaveURL(/127\.0\.0\.1:4300\/$/);
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();

  // Sans jeton, l'espace admin renvoie à la connexion.
  await page.goto(ROUTES.bonsEntree);
  await expect(page).toHaveURL(/\/super-admin-login/);
});
