import { expect, Page, test } from '@playwright/test';
import {
  capturerPartiesMultipart, choisirFiche, COMPTES, ecran, partieMultipart, ROUTES, seConnecter,
} from '../outils/outils';

/**
 * Lot 1 / 1d-2 : une pièce qui désigne une personne envoie l'id de sa fiche du Personnel ;
 * l'identité est recopiée par le serveur, jamais prise de la requête. La personne connectée
 * (évaluateur, validateur) vient du jeton.
 *
 * Jeu : ChangeUnits 9103 (agents Moussa Diop E2E-A01, Aminata Fall E2E-A02) et 9104 (compte
 * `formation@…` relié à la fiche « Ndeye Sarr » E2E-RH01, formation interne, session, grille
 * d'évaluation, bulletin brouillon de Moussa Diop).
 */

type Corps = Record<string, unknown>;

/** Corps JSON envoyé par la dernière requête attendue. */
function corpsEnvoye(reponse: import('@playwright/test').Response): Corps {
  return JSON.parse(reponse.request().postData() ?? '{}') as Corps;
}

async function soumettre(page: Page, bouton: string, url: string, methode: string) {
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes(url) && r.request().method() === methode),
    ecran(page).getByTestId(bouton).click(),
  ]);
  return reponse;
}

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.formation);
});

test('une sanction part en JSON avec la fiche seule ; le serveur recopie l\'identité', async ({ page }) => {
  await page.goto(`${ROUTES.sanctions}/nouvelle`);
  await choisirFiche(page, 'sanction-employe', 'Diop', 'E2E-A01');
  await ecran(page).getByTestId('sanction-type').selectOption('AVERTISSEMENT');
  await ecran(page).getByTestId('sanction-date-faits').fill('2026-12-01');
  await ecran(page).getByTestId('sanction-date').fill('2026-12-05');
  await ecran(page).getByTestId('sanction-motif').fill('Retards répétés constatés sur le site');

  const reponse = await soumettre(page, 'sanction-enregistrer', '/api/developpement-rh/sanctions', 'POST');
  expect(reponse.status()).toBe(201);
  const envoye = corpsEnvoye(reponse);
  expect(envoye['employeId']).toBe('e2e-dossier-agent-1');
  expect(envoye['nom']).toBeUndefined();
  const enregistre = await reponse.json() as Corps;
  expect(enregistre).toMatchObject({ nom: 'Diop', prenom: 'Moussa', matricule: 'E2E-A01', departement: 'Exploitation' });

  // Changement de statut depuis la fiche : PUT /{id}/statut (client généré)
  await page.goto(`${ROUTES.sanctions}/${String(enregistre['id'])}`);
  await expect(ecran(page).getByTestId('sanction-statut')).toBeVisible();
  await ecran(page).getByTestId('sanction-statut-choix').selectOption('ENTRETIEN_PLANIFIE');
  const statut = await soumettre(page, 'sanction-statut-appliquer', '/statut', 'PUT');
  expect(statut.status()).toBe(200);
  expect(corpsEnvoye(statut)).toEqual({ statut: 'ENTRETIEN_PLANIFIE' });
  await expect(ecran(page).getByTestId('sanction-statut')).toHaveText('Entretien planifié');

  // Historique disciplinaire : /historique/{employeId}
  const [historique] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/developpement-rh/sanctions/historique/e2e-dossier-agent-1')),
    page.goto(`${ROUTES.sanctions}/historique/e2e-dossier-agent-1`),
  ]);
  expect(historique.status()).toBe(200);
  await expect(ecran(page).getByTestId('historique-sanction')).not.toHaveCount(0);
});

test('un besoin de formation affiche le département et n\'envoie que la fiche', async ({ page }) => {
  await page.goto(`${ROUTES.besoinsFormation}/nouveau`);
  await choisirFiche(page, 'besoin-employe', 'Fall', 'E2E-A02');
  await expect(ecran(page).getByTestId('besoin-departement')).toHaveText('Exploitation');
  await ecran(page).getByTestId('besoin-competence').fill('Utilisation de l\'autolaveuse');

  const reponse = await soumettre(page, 'besoin-enregistrer', '/api/developpement-rh/formations/besoins', 'POST');
  expect(reponse.ok()).toBe(true);
  const envoye = corpsEnvoye(reponse);
  expect(envoye['employeId']).toBe('e2e-dossier-agent-2');
  expect(envoye['departement']).toBeUndefined();
  expect(await reponse.json()).toMatchObject({ nom: 'Fall', departement: 'Exploitation' });
});

test('une évaluation va jusqu\'à la validation ; l\'évaluatrice est la fiche du compte connecté', async ({ page }) => {
  await page.goto(`${ROUTES.evaluations}/nouvelle`);
  await choisirFiche(page, 'evaluation-employe', 'Diop', 'E2E-A01');
  await ecran(page).getByTestId('evaluation-grille').selectOption('e2e-grille-evaluation');
  await ecran(page).getByTestId('evaluation-periode').fill('2026-S2');
  const creation = await soumettre(page, 'evaluation-creer', '/api/developpement-rh/evaluations', 'POST');
  expect(creation.ok()).toBe(true);
  expect(corpsEnvoye(creation)['nom']).toBeUndefined();

  // Auto-évaluation : deux critères dans la grille du jeu
  await expect(ecran(page).getByTestId('evaluation-auto')).toBeVisible();
  await ecran(page).getByTestId('auto-note-4').nth(0).check();
  await ecran(page).getByTestId('auto-note-4').nth(1).check();
  const auto = await soumettre(page, 'evaluation-auto-soumettre', '/auto-evaluer', 'PUT');
  expect(auto.status()).toBe(200);

  // Évaluation du manager, évaluateur laissé vide
  await expect(ecran(page).getByTestId('evaluation-manager')).toBeVisible();
  await ecran(page).getByTestId('manager-note-3').nth(0).check();
  await ecran(page).getByTestId('manager-note-3').nth(1).check();
  const manager = await soumettre(page, 'evaluation-manager-soumettre', '/evaluer-manager', 'PUT');
  expect(manager.status()).toBe(200);
  expect(corpsEnvoye(manager)['evaluateurId']).toBeUndefined();
  await expect(ecran(page).getByTestId('evaluation-evaluateur-nom')).toHaveText('Ndeye Sarr');

  const validation = await soumettre(page, 'evaluation-valider', '/valider', 'PUT');
  expect(validation.status()).toBe(200);
  expect(await validation.json()).toMatchObject({ statut: 'VALIDE', validateurNom: 'Ndeye Sarr' });
});

test('une formation interne désigne sa formatrice par sa fiche', async ({ page }) => {
  await page.goto(`${ROUTES.formations}/nouvelle`);
  await ecran(page).getByTestId('formation-titre').fill('Gestes et postures');
  await ecran(page).getByTestId('formation-description').fill('Prévention des troubles musculo-squelettiques');
  await ecran(page).getByTestId('formation-type-formateur').selectOption('INTERNE');
  await choisirFiche(page, 'formation-formateur-fiche', 'Ndeye', 'E2E-RH01');

  const reponse = await soumettre(page, 'formation-enregistrer', '/api/developpement-rh/formations', 'POST');
  expect(reponse.ok()).toBe(true);
  const envoye = corpsEnvoye(reponse);
  expect(envoye).toMatchObject({ typeFormateur: 'INTERNE', formateurEmployeId: 'e2e-dossier-formatrice' });
  expect(envoye['formateurNom']).toBeUndefined();
  expect(await reponse.json()).toMatchObject({ formateurNom: 'Ndeye Sarr' });
});

test('un participant s\'inscrit par la recherche serveur et la route des participants', async ({ page }) => {
  await page.goto(`${ROUTES.sessionsFormation}/e2e-session-formation/participants`);
  await choisirFiche(page, 'participants-recherche', 'Fall', 'E2E-A02');
  await expect(ecran(page).getByTestId('participant-a-inscrire')).toHaveCount(1);

  const reponse = await soumettre(page, 'participants-inscrire',
    '/api/developpement-rh/formations/sessions/e2e-session-formation/participants', 'POST');
  expect(reponse.ok()).toBe(true);
  expect(corpsEnvoye(reponse)).toEqual({ employeId: 'e2e-dossier-agent-2' });
  await expect(ecran(page).getByTestId('participant-inscrit').filter({ hasText: 'Fall' })).toHaveCount(1);
});

test('le bulletin se valide par sa route ; la validatrice est le compte connecté', async ({ page }) => {
  await page.goto(`${ROUTES.bulletins}/e2e-bulletin-agent-1`);
  await expect(ecran(page).getByTestId('bulletin-statut')).toHaveText(/Brouillon/i);
  await ecran(page).getByTestId('bulletin-commentaire').fill('Contrôlé');

  const reponse = await soumettre(page, 'bulletin-valider', '/api/paie/bulletins/e2e-bulletin-agent-1/valider', 'PUT');
  expect(reponse.status()).toBe(200);
  expect(corpsEnvoye(reponse)).toEqual({ commentaire: 'Contrôlé' });
  await expect(ecran(page).getByTestId('bulletin-validateur')).toContainText('Ndeye Sarr');
  await expect(ecran(page).getByTestId('bulletin-payer')).toBeVisible();
});

test('le supérieur d\'une fiche se choisit par recherche ; son nom n\'est pas envoyé', async ({ page }) => {
  await capturerPartiesMultipart(page);
  await page.goto(`${ROUTES.modifierEmploye}/e2e-dossier-agent-2`);
  await ecran(page).getByRole('button', { name: 'Suivant' }).click();
  await choisirFiche(page, 'employe-superieur', 'Ndeye', 'E2E-RH01');

  // Chaque étape doit être franchie : une fiche incomplète bloque l'assistant (message d'étape),
  // ce qui doit faire échouer le parcours ici, avec ce message, et non 60 s plus loin.
  for (const etape of [3, 4, 5]) {
    await ecran(page).getByRole('button', { name: 'Suivant' }).click();
    await expect(ecran(page).getByText(`Étape ${etape} sur 5`)).toBeVisible();
  }
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/gestion-personnel/employes/e2e-dossier-agent-2')
      && r.request().method() === 'PUT'),
    ecran(page).locator('button[type="submit"]').click(),
  ]);
  expect(reponse.status()).toBe(200);
  // Corps multipart : la partie JSON « dossier » (Blob, invisible pour postData())
  const envoye = await partieMultipart(page, 'dossier');
  expect(envoye['superieurHierarchiqueId']).toBe('e2e-dossier-formatrice');
  expect(envoye['superieurHierarchiqueNom']).toBeUndefined();
  expect(await reponse.json()).toMatchObject({ superieurHierarchiqueNom: 'Ndeye Sarr' });
});
