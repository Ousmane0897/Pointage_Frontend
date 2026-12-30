import { expect, test } from '@playwright/test';
import { capture360, COMPTES, ecran, ouvrirFenetre, ROUTES, seConnecter } from '../outils/outils';

/**
 * Lot 1 / 1i : « Fichiers à vérifier », écran commun (Q4). La 0055 a copié deux fichiers douteux
 * du jeu 9107 : une attestation RH dont le contenu est une image (TYPE_DIVERGENT, RH) et la fiche
 * technique d'une matière première qui est une image (TYPE_NON_ADMIS, Stock). Chacun ne voit que
 * les cas de ses modules et décide avec VALIDATION ; la décision est motivée puis listée en
 * « traités ».
 */

const ROUTE = ROUTES.fichiersAVerifier;

test('la RH voit son cas seulement, le regarde, puis retire le fichier avec un motif', async ({ page }) => {
  await seConnecter(page, COMPTES.rh);
  await page.getByTestId('menu-fichiers-a-verifier').click();
  await expect(page).toHaveURL(new RegExp(`${ROUTE}$`));
  const zone = ecran(page);
  const ligne = zone.getByTestId('fichiers-a-verifier-ligne').filter({ hasText: 'attestation.pdf' });
  await expect(ligne).toHaveAttribute('data-motif', 'TYPE_DIVERGENT');
  await expect(zone.getByTestId('fichiers-a-verifier-ligne').filter({ hasText: 'fiche-tensioactif.pdf' })).toHaveCount(0);

  await ligne.getByTestId('fichiers-a-verifier-voir').click();
  await expect(zone.getByTestId('fichiers-a-verifier-apercu').locator('img')).toBeVisible();

  const panneau = zone.getByTestId('fichiers-a-verifier-panneau');
  await ouvrirFenetre(ligne.getByTestId('fichiers-a-verifier-decider'), panneau);
  await panneau.getByTestId('fichiers-a-verifier-action-RETIRER').check();
  await panneau.getByTestId('fichiers-a-verifier-motif-decision').fill('court');
  await expect(panneau.getByTestId('fichiers-a-verifier-valider')).toBeDisabled();
  await panneau.getByTestId('fichiers-a-verifier-motif-decision').fill('Image au lieu de l’attestation signée, à redemander');
  await capture360(page, '1i-04-fichiers-a-verifier');
  await panneau.getByTestId('fichiers-a-verifier-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ligne).toHaveCount(0);

  await zone.getByTestId('fichiers-a-verifier-traites').check();
  await expect(zone.getByTestId('fichiers-a-verifier-ligne').filter({ hasText: 'attestation.pdf' })
    .getByTestId('fichiers-a-verifier-decision')).toContainText('Retiré');
});

test('le Stock conserve la fiche technique reprise ; ce cas n\'est pas montré à la RH', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await page.goto(ROUTE);
  const zone = ecran(page);
  const ligne = zone.getByTestId('fichiers-a-verifier-ligne').filter({ hasText: 'fiche-tensioactif.pdf' })
    .and(zone.locator('[data-motif="TYPE_NON_ADMIS"]'));
  await expect(ligne).toHaveCount(1);
  await expect(zone.getByTestId('fichiers-a-verifier-ligne').filter({ hasText: 'attestation.pdf' })).toHaveCount(0);

  const panneau = zone.getByTestId('fichiers-a-verifier-panneau');
  await ouvrirFenetre(ligne.getByTestId('fichiers-a-verifier-decider'), panneau);
  await panneau.getByTestId('fichiers-a-verifier-action-CONSERVER').check();
  await panneau.getByTestId('fichiers-a-verifier-motif-decision').fill('Scan lisible de la fiche fournisseur, conservé');
  await panneau.getByTestId('fichiers-a-verifier-valider').click();
  await expect(panneau).toBeHidden();
  await expect(ligne).toHaveCount(0);
  await zone.getByTestId('fichiers-a-verifier-traites').check();
  await expect(zone.getByTestId('fichiers-a-verifier-ligne').filter({ hasText: 'fiche-tensioactif.pdf' }).first()
    .getByTestId('fichiers-a-verifier-decision')).toContainText('Conservé');
});
