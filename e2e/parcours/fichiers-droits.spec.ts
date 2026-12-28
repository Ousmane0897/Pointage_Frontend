import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter, URL_BACKEND } from '../outils/outils';
import { jeton } from './fichiers';

/**
 * Lot 1 / 1i : le droit sur un fichier se déduit de son propriétaire (`ControleAccesFichier`).
 * - La Directrice lit le dossier (LECTURE) : elle voit les pièces, sans déposer ni retirer.
 * - Le Responsable Commercial n'a aucun droit sur le Personnel : le serveur lui refuse la liste et
 *   le contenu (403) ; il n'a pas le menu « Fichiers à vérifier ».
 */

test('la Directrice voit les pièces du dossier sans pouvoir en déposer ni en retirer', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(`${ROUTES.ficheEmploye}/e2e-dossier-agent-2`);
  const zone = ecran(page);
  await zone.getByTestId('onglet-documents').click();
  const bloc = zone.getByTestId('pieces-jointes-employe');
  const piece = bloc.getByTestId('pieces-jointes-employe-ligne').filter({ hasText: 'certificat-formation.pdf' });
  await expect(piece).toHaveCount(1);
  await expect(piece.getByTestId('pieces-jointes-employe-telecharger')).toBeVisible();
  await expect(bloc.getByTestId('pieces-jointes-employe-deposer')).toHaveCount(0);
  await expect(piece.getByTestId('pieces-jointes-employe-retirer')).toHaveCount(0);
  await expect(piece.getByTestId('pieces-jointes-employe-remplacer')).toHaveCount(0);
});

test('sans droit sur le Personnel, le serveur refuse la liste et le contenu (403), sans menu', async ({ page, request }) => {
  const entetes = { Authorization: `Bearer ${await jeton(request, COMPTES.commercial)}` };
  const liste = await request.get(
    `${URL_BACKEND}/api/fichiers?proprietaireType=DOSSIER_EMPLOYE&proprietaireId=e2e-dossier-agent-2`, { headers: entetes });
  expect(liste.status()).toBe(403);
  const contenu = await request.get(`${URL_BACKEND}/api/fichiers/e2e-fichier-piece-libre`, { headers: entetes });
  expect(contenu.status()).toBe(403);

  await seConnecter(page, COMPTES.commercial);
  await expect(page.getByTestId('menu-clients')).toBeVisible();
  await expect(page.getByTestId('menu-fichiers-a-verifier')).toHaveCount(0);
});
