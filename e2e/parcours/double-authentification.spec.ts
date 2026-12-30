import { expect, Page, test } from '@playwright/test';
import { codeRecu, COMPTES, dernierSms, ecran, ROUTES, seConnecter, URL_BACKEND } from '../outils/outils';

/**
 * Lot 1 / 1k, double authentification par SMS (D9), profil e2e en double authentification active
 * avec le fournisseur factice ; comptes et numéros du jeu 9108 (`E2eSecuriteSeed`). Le code est lu
 * dans les SMS factices (`/api/developpement/sms`), puis saisi à l'écran comme un utilisateur.
 */

/** Mot de passe juste sur l'accueil : attend le 202 de l'étape du code et rend son corps. */
async function jusquAuCode(page: Page, compte: { email: string; motDePasse: string }): Promise<Record<string, unknown>> {
  await page.goto('/');
  await page.getByTestId('accueil-admin').click();
  await page.getByTestId('connexion-email').fill(compte.email);
  await page.getByTestId('connexion-mot-de-passe').fill(compte.motDePasse);
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/login') && r.request().method() === 'POST', { timeout: 30_000 }),
    page.getByTestId('connexion-valider').click(),
  ]);
  expect(reponse.status(), 'étape du second facteur').toBe(202);
  await expect(page.getByTestId('connexion-code')).toBeVisible();
  return (await reponse.json()) as Record<string, unknown>;
}

/** Un code de 6 chiffres différent de `code`. */
function autreCode(code: string): string {
  return String((Number(code) + 1) % 1_000_000).padStart(6, '0');
}

test('mot de passe juste : aucun jeton avant le code ; le code reçu par SMS ouvre la session', async ({ page, request }) => {
  // Par l'API : le 202 ne porte aucun jeton.
  const api = await request.post(`${URL_BACKEND}/api/login`, { data: { email: COMPTES.securite.email, password: COMPTES.securite.motDePasse } });
  expect(api.status()).toBe(202);
  const corps = (await api.json()) as Record<string, unknown>;
  expect(corps['deuxiemeFacteurRequis']).toBe(true);
  expect(corps['token']).toBeUndefined();

  await jusquAuCode(page, COMPTES.securite);
  await expect(page.getByTestId('connexion-etape-code')).toContainText('+221');
  await page.getByTestId('connexion-code').fill(await codeRecu(request, COMPTES.securite.email));
  await page.getByTestId('connexion-code-valider').click();
  await expect(page).toHaveURL(/\/admin\//);
});

test('renvoi : bloqué pendant le compte à rebours, puis un nouveau code remplace le précédent', async ({ page, request }) => {
  // Délai entre deux envois annoncé par le serveur : quelques secondes en profil e2e (jeu 9108),
  // 60 s ailleurs. Aucune attente fixe : on attend l'état du bouton.
  const etape = await jusquAuCode(page, COMPTES.securite);
  const delai = Number(etape['delaiRenvoiSecondes']);
  expect(delai, 'délai raccourci du jeu e2e').toBeGreaterThan(0);
  expect(delai).toBeLessThanOrEqual(10);
  const renvoyer = page.getByTestId('connexion-code-renvoyer');
  await expect(renvoyer).toBeDisabled();
  await expect(renvoyer).toContainText('Nouveau code dans');
  const premier = await codeRecu(request, COMPTES.securite.email);
  const smsPremier = await dernierSms(request, COMPTES.securite.email);

  await expect(renvoyer).toBeEnabled({ timeout: (delai + 10) * 1000 });
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/login/deuxieme-facteur/renvoyer')),
    renvoyer.click(),
  ]);
  expect(reponse.status()).toBe(200);
  const second = await codeRecu(request, COMPTES.securite.email, smsPremier);

  if (second !== premier) {
    // L'ancien code n'est plus valable : message, l'étape continue.
    await page.getByTestId('connexion-code').fill(premier);
    await page.getByTestId('connexion-code-valider').click();
    await expect(page.getByTestId('connexion-code-erreur')).toContainText('Code incorrect');
  }
  await page.getByTestId('connexion-code').fill(second);
  await page.getByTestId('connexion-code-valider').click();
  await expect(page).toHaveURL(/\/admin\//);
});

test('trois codes faux : verrouillage, retour au mot de passe, puis connexion refusée (423)', async ({ page, request }) => {
  await jusquAuCode(page, COMPTES.verrou);
  const faux = autreCode(await codeRecu(request, COMPTES.verrou.email));

  for (let essai = 1; essai <= 2; essai++) {
    await page.getByTestId('connexion-code').fill(faux);
    await page.getByTestId('connexion-code-valider').click();
    await expect(page.getByTestId('connexion-code-erreur'), `essai ${essai}`).toContainText('Code incorrect');
  }
  await page.getByTestId('connexion-code').fill(faux);
  const [troisieme] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/login/deuxieme-facteur')),
    page.getByTestId('connexion-code-valider').click(),
  ]);
  expect(troisieme.status()).toBe(423);
  // Étape terminée : retour au formulaire du mot de passe, sans session.
  await expect(page.getByTestId('connexion-code')).toHaveCount(0);
  await expect(page.getByTestId('connexion-mot-de-passe')).toBeVisible();
  await expect(page).not.toHaveURL(/\/admin\//);

  const ensuite = await request.post(`${URL_BACKEND}/api/login`, { data: { email: COMPTES.verrou.email, password: COMPTES.verrou.motDePasse } });
  expect(ensuite.status()).toBe(423);
  expect(((await ensuite.json()) as { error?: string }).error).toBe('COMPTE_VERROUILLE');
});

test('Sécurité et SMS : fournisseur factice, double authentification effective, SMS de développement', async ({ page }) => {
  // La Directrice (DIRECTION) passe elle aussi l'étape du code (seConnecter le fait).
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.securite);
  const vue = ecran(page);
  await expect(vue.getByTestId('securite-fournisseur')).toContainText('factice');
  await expect(vue.getByTestId('securite-effective')).toContainText('oui');
  await expect(vue.getByTestId('securite-sans-fournisseur')).toHaveCount(0);
  await expect(vue.getByTestId('sms-developpement')).toBeVisible();
  await expect(vue.getByTestId('sms-ligne').first()).toBeVisible();
});
