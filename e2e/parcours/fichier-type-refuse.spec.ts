import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';
import { estDepot, fichier } from './fichiers';

/**
 * Lot 1 / 1i : le type se reconnaît par la signature, jamais par le nom ni le type annoncé. Un texte
 * nommé `.pdf` et annoncé `application/pdf` passe le contrôle de l'écran mais le serveur le refuse
 * (415 `TYPE_NON_ADMIS`) ; son message s'affiche en toast et rien n'est ajouté.
 */
test('un faux PDF est refusé par le serveur, message affiché, liste inchangée', async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
  await page.goto(`${ROUTES.ficheEmploye}/e2e-dossier-agent-2`);
  const zone = ecran(page);
  await zone.getByTestId('onglet-documents').click();
  const bloc = zone.getByTestId('pieces-jointes-employe');
  await expect(bloc.getByTestId('pieces-jointes-employe-ligne').first()).toBeVisible();
  const avant = await bloc.getByTestId('pieces-jointes-employe-ligne').count();

  const depot = page.waitForResponse(estDepot);
  await bloc.getByTestId('pieces-jointes-employe-champ')
    .setInputFiles(fichier('releve.pdf', 'application/pdf', Buffer.from("Ceci n'est pas un PDF, seulement du texte.\n")));
  const reponse = await depot;
  expect(reponse.status()).toBe(415);
  const corps = (await reponse.json()) as { error: string; message: string };
  expect(corps).toMatchObject({ error: 'TYPE_NON_ADMIS' });
  // Le refus d'un dépôt s'affiche en toast (message du serveur) ; le bloc garde sa liste.
  await expect(page.locator('.toast-error')).toContainText(corps.message);
  await expect(bloc.getByTestId('pieces-jointes-employe-erreur')).toHaveCount(0);
  await expect(bloc.getByTestId('pieces-jointes-employe-ligne')).toHaveCount(avant);
  await expect(bloc.getByTestId('pieces-jointes-employe-ligne').filter({ hasText: 'releve.pdf' })).toHaveCount(0);
});
