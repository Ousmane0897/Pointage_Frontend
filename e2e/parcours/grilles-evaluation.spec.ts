import { expect, Page, test } from '@playwright/test';
import { COMPTES, ecran, ouvrirFenetre, ROUTES, seConnecter } from '../outils/outils';

/**
 * Correctifs e2e 1d-2 : les grilles d'évaluation RH sont servies par le serveur (elles ne l'étaient
 * pas : l'écran recevait un 404). Création, recherche, modification sous verrou optimiste,
 * désactivation motivée et réactivation ; pas de suppression.
 *
 * Compte : `formation@…` (Responsable RH, VALIDATION sur `rh.evaluations`). Titre unique par passage,
 * la base e2e étant remise à zéro à chaque lancement.
 */

const TITRE = `Grille e2e ${Date.now()}`;

async function attendre(page: Page, action: () => Promise<unknown>, url: string, methode: string) {
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().includes(url) && r.request().method() === methode),
    action(),
  ]);
  return reponse;
}

function ligne(page: Page) {
  return ecran(page).getByTestId('grille-ligne').filter({ hasText: TITRE });
}

test.beforeEach(async ({ page }) => {
  await seConnecter(page, COMPTES.formation);
});

test('une grille se crée, se modifie, se désactive avec un motif et se réactive', async ({ page }) => {
  // Création : deux critères dont la somme des poids vaut 100
  await page.goto(`${ROUTES.grillesEvaluation}/nouvelle`);
  await ecran(page).getByTestId('grille-titre').fill(TITRE);
  for (const [code, libelle, poids] of [['QUAL', 'Qualité du travail', '70'], ['PONC', 'Ponctualité', '30']]) {
    await ecran(page).getByTestId('grille-ajouter-critere').click();
    await ecran(page).getByTestId('critere-code').last().fill(code);
    await ecran(page).getByTestId('critere-libelle').last().fill(libelle);
    await ecran(page).getByTestId('critere-poids').last().fill(poids);
  }
  const creation = await attendre(page, () => ecran(page).getByTestId('grille-enregistrer').click(),
    '/api/developpement-rh/evaluations/grilles', 'POST');
  expect(creation.status()).toBe(201);
  expect(await creation.json()).toMatchObject({ titre: TITRE, actif: true, version: 0 });

  // Liste et recherche
  await page.waitForURL(`**${ROUTES.grillesEvaluation}`);
  await ecran(page).getByTestId('grilles-recherche').fill(TITRE);
  await attendre(page, () => ecran(page).getByTestId('grilles-recherche').press('Enter'),
    '/api/developpement-rh/evaluations/grilles?', 'GET');
  await expect(ligne(page)).toHaveCount(1);
  await expect(ligne(page).getByTestId('grille-statut')).toHaveText('Active');

  // Modification : la version lue part avec le PUT
  await ligne(page).getByTitle('Modifier').click();
  await expect(ecran(page).getByTestId('grille-titre')).toHaveValue(TITRE);
  await ecran(page).getByTestId('critere-poids').first().fill('60');
  await ecran(page).getByTestId('critere-poids').last().fill('40');
  const modification = await attendre(page, () => ecran(page).getByTestId('grille-enregistrer').click(),
    '/api/developpement-rh/evaluations/grilles/', 'PUT');
  expect(modification.status()).toBe(200);
  expect(JSON.parse(modification.request().postData() ?? '{}')['version']).toBe(0);
  expect((await modification.json())['version']).toBe(1);

  // Désactivation : motif trop court refusé par l'écran, puis motif valable
  await page.waitForURL(`**${ROUTES.grillesEvaluation}`);
  await ecran(page).getByTestId('grilles-recherche').fill(TITRE);
  await attendre(page, () => ecran(page).getByTestId('grilles-recherche').press('Enter'),
    '/api/developpement-rh/evaluations/grilles?', 'GET');
  await ouvrirFenetre(ligne(page).getByTestId('grille-desactiver'), ecran(page).getByTestId('grille-motif'));
  await ecran(page).getByTestId('grille-motif').fill('court');
  await expect(ecran(page).getByTestId('grille-confirmer-desactivation')).toBeDisabled();
  await ecran(page).getByTestId('grille-motif').fill('Remplacée par la grille de 2027');
  const desactivation = await attendre(page, () => ecran(page).getByTestId('grille-confirmer-desactivation').click(),
    '/desactiver', 'POST');
  expect(desactivation.status()).toBe(200);
  await expect(ligne(page).getByTestId('grille-statut')).toHaveText('Désactivée');
  await expect(ligne(page).getByTestId('grille-motif-affiche')).toContainText('Remplacée par la grille de 2027');

  // Réactivation
  const reactivation = await attendre(page, () => ligne(page).getByTestId('grille-reactiver').click(), '/reactiver', 'POST');
  expect(reactivation.status()).toBe(200);
  await expect(ligne(page).getByTestId('grille-statut')).toHaveText('Active');
});
