import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';
import { estDepot, fichier, PNG } from './fichiers';

/**
 * Lot 1 / 1i, dossier du Personnel et sanction (compte RH, jeu 9107 sur la fiche E2E-A02) :
 * - les documents RH gardent leur carte (type, expiration, validation) ; leur fichier, repris par la
 *   0055, se voit et se télécharge avec le jeton (l'ancien lien direct partait sans jeton) ;
 * - « Autres pièces » : pièce libre déjà déposée, dépôt d'une image ;
 * - fiche sanction : la pièce reprise est listée et une pièce se dépose (CDC §5.10, défaut de 1d-2).
 */

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
});

test('le document RH repris se voit et se télécharge ; une autre pièce se dépose sur le dossier', async ({ page }) => {
  await page.goto(`${ROUTES.ficheEmploye}/e2e-dossier-agent-2`);
  const zone = ecran(page);
  await zone.getByTestId('onglet-documents').click();

  const cni = zone.getByTestId('document-rh').filter({ hasText: "Carte d'identité" });
  await cni.getByTestId('document-rh-apercu').click();
  await expect(zone.getByTestId('document-rh-apercu-pdf')).toBeVisible();
  await zone.getByTestId('document-rh-fermer-apercu').click();
  await expect(zone.getByTestId('document-rh-zone-apercu')).toHaveCount(0);
  const [telechargement] = await Promise.all([
    page.waitForEvent('download'),
    cni.getByTestId('document-rh-telecharger').click(),
  ]);
  // Nom proposé : celui du document (le DTO ne porte pas le nom du fichier d'origine)
  expect(telechargement.suggestedFilename()).toMatch(/^Carte/);

  const bloc = zone.getByTestId('pieces-jointes-employe');
  await expect(bloc.getByTestId('pieces-jointes-employe-ligne').filter({ hasText: 'certificat-formation.pdf' })).toHaveCount(1);
  const depot = page.waitForResponse(estDepot);
  await bloc.getByTestId('pieces-jointes-employe-champ').setInputFiles(fichier('badge.png', 'image/png', PNG));
  expect((await depot).status()).toBe(201);
  const badge = bloc.getByTestId('pieces-jointes-employe-ligne').filter({ hasText: 'badge.png' });
  await badge.getByTestId('pieces-jointes-employe-apercu').click();
  await expect(bloc.getByTestId('pieces-jointes-employe-apercu-image')).toBeVisible();
  await capture360(page, '1i-02-pieces-jointes-employe');
});

test('la fiche sanction liste la pièce reprise et en reçoit une nouvelle', async ({ page }) => {
  await page.goto(`${ROUTES.sanctions}/e2e-sanction-avertissement`);
  const bloc = ecran(page).getByTestId('pieces-jointes-sanction');
  await expect(bloc.getByTestId('pieces-jointes-sanction-ligne').filter({ hasText: 'constat.pdf' })).toHaveCount(1);
  const depot = page.waitForResponse(estDepot);
  await bloc.getByTestId('pieces-jointes-sanction-champ').setInputFiles(fichier('photo-pointeuse.png', 'image/png', PNG));
  expect((await depot).status()).toBe(201);
  await expect(bloc.getByTestId('pieces-jointes-sanction-ligne').filter({ hasText: 'photo-pointeuse.png' })).toHaveCount(1);
  await capture360(page, '1i-03-pieces-jointes-sanction');
});
