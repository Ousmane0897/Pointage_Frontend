import { expect, Page, test } from '@playwright/test';
import { COMPTES, ecran, EXERCICE, ouvrirFenetre, seConnecter } from '../outils/outils';

/**
 * Écrans de paramètres de module datés (lot 1 / 1c, D7) : enregistrer programme une nouvelle
 * version (date d'effet, motif) au lieu d'écraser la valeur ; la version programmée est annoncée.
 * Et le calendrier des jours fériés : un férié s'annule avec un motif, il ne se supprime plus.
 */
function demain(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().substring(0, 10);
}

function demainFr(): string {
  const [a, m, j] = demain().split('-');
  return `${j}/${m}/${a}`;
}

async function programmer(page: Page, motif: string): Promise<void> {
  const bloc = ecran(page).getByTestId('programmation-datee');
  await bloc.getByTestId('programmation-date-effet').fill(demain());
  await bloc.getByTestId('programmation-motif').fill(motif);
}

test('barème des congés : nouvelle version programmée à une date d\'effet', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto('/admin/rh/temps-et-presences/conges/parametres');
  const champ = ecran(page).locator('[formcontrolname="joursAcquisParMois"]');
  await expect(champ).toHaveValue('2');

  await champ.fill('3');
  await programmer(page, 'Accord d\'entreprise du mois prochain');
  await ecran(page).getByTestId('parametres-conges-enregistrer').click();

  await expect(ecran(page).getByTestId('programmation-prochaine')).toContainText(demainFr());
  await expect(champ).toHaveValue('2'); // la valeur du jour ne change pas
});

test('escalade Terrain : nouvelle version programmée à une date d\'effet', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto('/admin/exploitation-v2/terrain/alertes/parametres');
  const champ = ecran(page).locator('[formcontrolname="delaiRetardMinutes"]');
  await expect(champ).toHaveValue('15');

  await champ.fill('20');
  await programmer(page, 'Délai allongé pour les sites éloignés');
  await ecran(page).getByTestId('parametres-escalade-enregistrer').click();

  await expect(ecran(page).getByTestId('programmation-prochaine')).toContainText(demainFr());
  await expect(champ).toHaveValue('15');
});

test('méthode globale de valorisation : choix programmé à une date d\'effet', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto('/admin/stock-v2/valorisation-financiere/cout-unitaire');

  await ecran(page).getByTestId('methode-globale-CUMP').click();
  await programmer(page, 'Passage au coût moyen pondéré');
  await ecran(page).getByTestId('methode-globale-programmer').click();

  await expect(ecran(page).getByTestId('methode-globale-prochaine')).toContainText(demainFr());
  await expect(ecran(page).getByTestId('programmation-datee')).toHaveCount(0);
});

test('jour férié : annulé avec un motif, il reste affiché barré', async ({ page }) => {
  const date = `${EXERCICE}-08-15`;
  await seConnecter(page, COMPTES.directrice);
  await page.goto('/admin/rh/temps-et-presences/jours-feries');

  await ecran(page).getByTestId('ferie-ajouter').click();
  await ecran(page).locator('input[formcontrolname="date"]').fill(date);
  await ecran(page).locator('input[formcontrolname="libelle"]').fill('Assomption');
  await ecran(page).getByRole('button', { name: 'Enregistrer' }).click();
  const ligne = ecran(page).getByTestId(`ferie-${date}`);
  await expect(ligne).toContainText('Assomption');

  const fenetre = ecran(page).getByTestId('ferie-annulation');
  await ouvrirFenetre(ligne.getByTestId('ferie-annuler'), fenetre);
  await fenetre.getByTestId('ferie-motif').fill('court');
  await expect(fenetre.getByTestId('ferie-confirmer-annulation')).toBeDisabled();
  await fenetre.getByTestId('ferie-motif').fill('Saisi sur la mauvaise année');
  await fenetre.getByTestId('ferie-confirmer-annulation').click();

  await expect(fenetre).toBeHidden();
  await expect(ligne.getByTestId('ferie-annule')).toBeVisible();
  await expect(ligne.getByTestId('ferie-annuler')).toHaveCount(0);
});
