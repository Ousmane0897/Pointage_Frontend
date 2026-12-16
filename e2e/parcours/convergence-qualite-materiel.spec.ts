import { expect, test } from '@playwright/test';
import { capturerPartiesMultipart, COMPTES, ecran, partieMultipart, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1d-2 : contrôle qualité chimie et maintenance programmée du matériel Terrain.
 *
 * Jeu : ChangeUnits 9103 (agent Moussa Diop E2E-A01) et 9104 (compte `qualite@…` relié à la fiche
 * « Awa Fall » E2E-Q01, profil de saisie contrôle chimie + matériel ; lot LOT-E2E-0001 en attente
 * de contrôle ; matériel E2E-MAT-1).
 */

type Corps = Record<string, unknown>;

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.qualite);
});

test('un contrôle chimie sans contrôleur choisi prend la fiche du compte connecté', async ({ page }) => {
  await capturerPartiesMultipart(page);
  await page.goto(`${ROUTES.controlesChimie}/nouveau/e2e-lot-a-controler`);
  await expect(ecran(page).getByTestId('formulaire-controle-chimie')).toBeVisible();
  await expect(ecran(page).getByTestId('controle-chimie-enregistrer')).toBeEnabled();

  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/production-chimie/controle-qualite/controles')
      && r.request().method() === 'POST'),
    ecran(page).getByTestId('controle-chimie-enregistrer').click(),
  ]);
  expect(reponse.status()).toBe(201);
  // Corps multipart : la partie JSON « controle » (Blob, invisible pour postData()) ne porte ni
  // contrôleur ni nom. Lue dans la page : un corps vide ne doit pas faire passer ce contrôle.
  const envoye = await partieMultipart(page, 'controle');
  expect(envoye['lotId']).toBe('e2e-lot-a-controler');
  expect(envoye).not.toHaveProperty('controleurId');
  expect(envoye).not.toHaveProperty('controleurNom');
  const enregistre = await reponse.json() as Corps;
  expect(enregistre).toMatchObject({ controleurId: 'e2e-dossier-qualite', controleurNom: 'Awa Fall' });

  await page.goto(`${ROUTES.controlesChimie}/${String(enregistre['id'])}`);
  await expect(ecran(page).getByTestId('controle-chimie-controleur-nom')).toHaveText('Awa Fall');
});

test('une maintenance programmée désigne son technicien par sa fiche ; le serveur recopie le nom', async ({ page }) => {
  await page.goto(ROUTES.maintenanceMateriel);
  await ecran(page).getByTestId('maintenance-programmer').click();
  const dialogue = page.getByRole('dialog');
  await dialogue.locator('#programmation-materielId').selectOption('e2e-materiel-1');
  const dans15Jours = new Date(Date.now() + 15 * 86_400_000).toISOString().substring(0, 10);
  await dialogue.locator('#programmation-dateProgrammee').fill(dans15Jours);
  await dialogue.locator('#programmation-description').fill('Changement des brosses et contrôle de la batterie');

  // Le sélecteur est dans l'overlay du dialogue, hors de la zone de contenu
  const selecteur = dialogue.getByTestId('maintenance-programmee-technicien');
  const champ = selecteur.getByTestId('selecteur-agent-recherche');
  await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/referentiels/employes') && r.status() === 200),
    champ.pressSequentially('Diop'),
  ]);
  await selecteur.getByTestId('selecteur-agent-resultat').filter({ hasText: 'E2E-A01' }).dispatchEvent('mousedown');

  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/terrain/materiel/maintenance-programmee')
      && r.request().method() === 'POST'),
    dialogue.getByTestId('maintenance-programmee-confirmer').click(),
  ]);
  expect(reponse.status()).toBe(201);
  const envoye = JSON.parse(reponse.request().postData() ?? '{}') as Corps;
  expect(envoye).toMatchObject({ materielId: 'e2e-materiel-1', technicienEmployeId: 'e2e-dossier-agent-1' });
  expect(envoye['technicienNom']).toBeUndefined();
  expect(await reponse.json()).toMatchObject({ technicienEmployeId: 'e2e-dossier-agent-1', technicienNom: 'Moussa Diop' });
});
