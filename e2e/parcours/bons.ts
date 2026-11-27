import { expect, Page } from '@playwright/test';
import { capture360, choisirDansSelecteur, ROUTES, ecran } from '../outils/outils';

export const SITE_E2E = "Site d'essai E2E";

/** Crée un bon d'entrée brouillon d'une ligne ; renvoie l'URL de sa fiche. */
export async function creerBonEntree(page: Page, codeArticle: string, quantite: number, capture?: string): Promise<string> {
  await page.goto(`${ROUTES.bonsEntree}/nouveau`);
  await choisirDansSelecteur(ecran(page).getByTestId('bon-site'), 'E2E', SITE_E2E);
  await ajouterLigne(page, codeArticle, quantite);
  if (capture) await capture360(page, capture);
  await ecran(page).getByTestId('bon-enregistrer').click();
  return attendreFicheBrouillon(page, ROUTES.bonsEntree);
}

/** Crée un bon de sortie brouillon d'une ligne, destiné à un client externe ; renvoie l'URL de sa fiche. */
export async function creerBonSortie(page: Page, codeArticle: string, quantite: number, capture?: string): Promise<string> {
  await page.goto(`${ROUTES.bonsSortie}/nouveau`);
  await choisirDansSelecteur(ecran(page).getByTestId('bon-site'), 'E2E', SITE_E2E);
  await ecran(page).getByTestId('bon-destinataire-CLIENT').check();
  await ecran(page).getByTestId('bon-destinataire-client').fill('Client externe E2E');
  await ajouterLigne(page, codeArticle, quantite);
  if (capture) await capture360(page, capture);
  await ecran(page).getByTestId('bon-enregistrer').click();
  return attendreFicheBrouillon(page, ROUTES.bonsSortie);
}

/** Renseigne l'unique ligne du bon (le formulaire de sortie en ouvre déjà une, vide). */
async function ajouterLigne(page: Page, codeArticle: string, quantite: number): Promise<void> {
  const lignes = ecran(page).getByTestId('ligne-bon');
  await expect(ecran(page).getByTestId('ligne-ajouter')).toBeVisible();
  if ((await lignes.count()) === 0) await ecran(page).getByTestId('ligne-ajouter').click();
  await expect(lignes).toHaveCount(1);
  const ligne = lignes.first();
  await choisirDansSelecteur(ligne, codeArticle, codeArticle);
  await ligne.getByTestId('ligne-quantite').fill(String(quantite));
}

async function attendreFicheBrouillon(page: Page, racine: string): Promise<string> {
  await expect(page).toHaveURL(new RegExp(`${racine}/[0-9a-f]{24}$`));
  await expect(ecran(page).getByTestId('piece-numero')).toHaveText(/^BROUILLON-/);
  await expect(ecran(page).getByTestId('piece-statut')).toHaveText('Brouillon');
  return page.url();
}

/** Soumet puis valide le bon ouvert : il devient Effectif. */
export async function soumettreEtValider(page: Page): Promise<void> {
  await ecran(page).getByTestId('bon-soumettre').click();
  await page.getByTestId('confirm-dialog-confirmer').click();
  await expect(ecran(page).getByTestId('piece-statut')).toHaveText('Soumis');
  await ecran(page).getByTestId('bon-valider').click();
  await page.getByTestId('confirm-dialog-confirmer').click();
  await expect(ecran(page).getByTestId('piece-statut')).toHaveText('Effectif');
}
