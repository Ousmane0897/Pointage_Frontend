import { expect, test } from '@playwright/test';
import { COMPTES, ecran, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1f : « Cas à trancher » de la reprise des tiers et des champs de paie des grilles, ouverts
 * par les migrations rejouées au démarrage (jeu 9106). Jamais de rattachement deviné ; chaque
 * décision est motivée puis appliquée par le serveur.
 */

test('Commercial : deux hôtels proches sont le même client, fusionnés dans la fiche gardée', async ({ page }) => {
  await seConnecter(page, COMPTES.commercial);
  await page.goto(ROUTES.casATrancherClients);
  const zone = ecran(page);
  const ligne = zone.getByTestId('cas-tiers-ligne').filter({ hasText: /Essai Ter[ae]nga/ });
  await expect(ligne).toHaveCount(1);
  await expect(ligne.getByTestId('cas-tiers-motif')).toContainText('proches');
  await ligne.getByTestId('cas-tiers-decider').click();
  const panneau = zone.getByTestId('cas-tiers-panneau');
  await expect(panneau.getByTestId('cas-tiers-candidat')).toHaveCount(1);
  await panneau.getByTestId('cas-tiers-candidat').check();
  await panneau.getByTestId('cas-tiers-motif-decision').fill('Même hôtel, orthographe différente');
  await panneau.getByTestId('cas-tiers-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ligne).toHaveCount(0);

  await zone.getByTestId('cas-tiers-traites').check();
  await expect(zone.getByTestId('cas-tiers-ligne').filter({ hasText: /Essai Ter[ae]nga/ }).getByTestId('cas-tiers-decision'))
    .toContainText('fusionner');
});

test('Finances : deux fournisseurs proches restent distincts', async ({ page }) => {
  await seConnecter(page, COMPTES.finances);
  await page.goto(ROUTES.casATrancherFournisseurs);
  const zone = ecran(page);
  const ligne = zone.getByTestId('cas-tiers-ligne').filter({ hasText: 'Nettoyage Pro Dakar' });
  await expect(ligne).toHaveCount(1);
  await ligne.getByTestId('cas-tiers-decider').click();
  const panneau = zone.getByTestId('cas-tiers-panneau');
  await panneau.getByTestId('cas-tiers-action-DISTINCTS').check();
  await panneau.getByTestId('cas-tiers-motif-decision').fill('Deux sociétés distinctes, NINEA différents');
  await panneau.getByTestId('cas-tiers-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ligne).toHaveCount(0);
});

test('RH : le n° IPRES de la grille reprise devient celui de l\'employeur, le RIB va au seul employé', async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
  await page.goto(ROUTES.grilleSalariale);
  await ecran(page).getByTestId('grille-cas-a-trancher').click();
  const zone = ecran(page);
  await expect(zone.getByTestId('cas-grille-ligne')).toHaveCount(3);

  const ipres = zone.getByTestId('cas-grille-ligne').filter({ has: page.getByTestId('cas-grille-champ').getByText('N° IPRES') });
  await expect(ipres.getByTestId('cas-grille-valeur')).toHaveText('E2E-IPRES-0001');
  await ipres.getByTestId('cas-grille-decider').click();
  let panneau = zone.getByTestId('cas-grille-panneau');
  await expect(panneau.getByTestId('cas-grille-action-EMPLOYE')).toHaveCount(0);
  await panneau.getByTestId('cas-grille-action-EMPLOYEUR').check();
  await panneau.getByTestId('cas-grille-motif-decision').fill('Numéro IPRES de l’entreprise');
  await panneau.getByTestId('cas-grille-valider').click();
  await expect(panneau).toBeHidden();
  await expect(zone.getByTestId('cas-grille-ligne')).toHaveCount(2);

  const rib = zone.getByTestId('cas-grille-ligne').filter({ has: page.getByTestId('cas-grille-champ').getByText('RIB') });
  await expect(rib).toContainText('E2E-P01');
  await rib.getByTestId('cas-grille-decider').click();
  panneau = zone.getByTestId('cas-grille-panneau');
  await panneau.getByTestId('cas-grille-action-EMPLOYE').check();
  await panneau.getByTestId('cas-grille-motif-decision').fill('RIB du seul salarié de la grille');
  await panneau.getByTestId('cas-grille-valider').click();
  await expect(panneau).toBeHidden();
  await expect(zone.getByTestId('cas-grille-ligne')).toHaveCount(1);
});
