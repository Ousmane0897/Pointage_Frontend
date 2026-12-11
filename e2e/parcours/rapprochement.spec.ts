import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1d : ce que la reprise n'a pas pu décider seule se tranche à l'écran (jeu `E2eReferentielsSeed`,
 * migrations 0031, 0032 et 0034 rejouées au démarrage). Rien n'est fusionné automatiquement.
 */

test('la Directrice passe un ancien compte sans fiche en accès externe, avec une date de fin', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.rapprochementComptes);
  const ligne = ecran(page).getByTestId('rapprochement-ligne').filter({ hasText: 'sans.fiche@e2e.pointic.test' });
  await expect(ligne).toHaveCount(1);
  await expect(ligne.getByTestId('rapprochement-motif')).toHaveText(/Aucune fiche/);
  // Les cas contradictoires et multiples sont listés eux aussi, avec leur motif.
  await expect(ecran(page).getByTestId('rapprochement-motif').filter({ hasText: 'critères désignent des fiches différentes' })).toHaveCount(1);
  await expect(ecran(page).getByTestId('rapprochement-motif').filter({ hasText: 'Plusieurs fiches correspondent' })).toHaveCount(1);

  await ligne.getByTestId('rapprochement-decider').click();
  const panneau = ecran(page).getByTestId('rapprochement-panneau');
  await panneau.getByTestId('rapprochement-action-EXTERNE').check();
  await panneau.getByTestId('rapprochement-motif-decision').fill('Prestataire extérieur, sans fiche');
  await expect(panneau.getByTestId('rapprochement-valider')).toBeDisabled();
  await panneau.getByTestId('rapprochement-date-fin').fill(`${new Date().getUTCFullYear() + 1}-06-30`);
  await capture360(page, '1d-10-rapprochement-compte');
  await panneau.getByTestId('rapprochement-valider').click();

  await expect(panneau).toBeHidden();
  await expect(ecran(page).getByTestId('rapprochement-ligne').filter({ hasText: 'sans.fiche@e2e.pointic.test' })).toHaveCount(0);
  await ecran(page).getByTestId('rapprochement-traites').click();
  await expect(ecran(page).getByTestId('rapprochement-ligne').filter({ hasText: 'sans.fiche@e2e.pointic.test' })).toContainText(/Accès externe/);
});

test('la Directrice relie un compte à l\'une des fiches candidates', async ({ page }) => {
  await seConnecter(page, COMPTES.directrice);
  await page.goto(ROUTES.rapprochementComptes);
  const ligne = ecran(page).getByTestId('rapprochement-ligne').filter({ hasText: 'm.sow@e2e.pointic.test' });
  await ligne.getByTestId('rapprochement-decider').click();
  const panneau = ecran(page).getByTestId('rapprochement-panneau');
  const fiche = panneau.getByTestId('rapprochement-fiche');
  const valeur = await fiche.locator('option', { hasText: 'E2E-M06' }).getAttribute('value');
  await fiche.selectOption(valeur ?? '');
  await panneau.getByTestId('rapprochement-motif-decision').fill('Adresse de Mariama Sow, vérifiée');
  await panneau.getByTestId('rapprochement-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ecran(page).getByTestId('rapprochement-ligne').filter({ hasText: 'm.sow@e2e.pointic.test' })).toHaveCount(0);
});

test('la RH rend un téléphone en double à une fiche du groupe, sans fusion', async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
  await page.goto(ROUTES.casATrancher);
  const ligne = ecran(page).getByTestId('cas-ligne').filter({ hasText: 'Même téléphone' });
  await expect(ligne).toHaveCount(1);
  await expect(ecran(page).getByTestId('cas-ligne').filter({ hasText: 'Même nom et même date de naissance' })).toHaveCount(1);

  await ligne.getByTestId('cas-decider').click();
  const panneau = ecran(page).getByTestId('cas-panneau');
  await panneau.getByTestId('cas-fiche').first().check();
  await panneau.getByTestId('cas-motif-decision').fill('Numéro confirmé par Cheikh Ndiaye');
  await capture360(page, '1d-11-cas-a-trancher');
  await panneau.getByTestId('cas-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ecran(page).getByTestId('cas-ligne').filter({ hasText: 'Même téléphone' })).toHaveCount(0);

  // Les anciennes fiches sans lien sûr attendent elles aussi une décision.
  await ecran(page).getByTestId('cas-nature-FICHE_LEGACY').click();
  await expect(ecran(page).getByTestId('cas-ligne')).toHaveCount(2);
});
