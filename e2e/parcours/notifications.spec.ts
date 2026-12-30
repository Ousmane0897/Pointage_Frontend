import { expect, Page, test } from '@playwright/test';
import { COMPTES, ecran, seConnecter } from '../outils/outils';
import { creerBonEntree } from './bons';

/**
 * Lot 1 / 1k, notifications persistées (D14) : un bon soumis par le contrôleur de stock produit une
 * notification `BON_SOUMIS` pour chaque gestionnaire (VALIDATION sur `stock.workflowValidation`,
 * dont la Directrice). Elle arrive **en direct** dans la cloche (`/user/queue/notifications`,
 * principal STOMP = identifiant du compte), mène au bon et se marque lue.
 * Deux bons sont soumis : une fois le premier ouvert (donc lu), le second reste non lu, ce qui
 * permet d'éprouver « Tout marquer comme lu » (grisé à bon droit quand il ne reste rien à lire).
 * Bons d'entrée de l'article d'abandon, laissés soumis : aucun stock ni numéro touché.
 */

/** Crée et soumet un bon d'entrée brouillon ; renvoie son URL et sa référence `BROUILLON-…`. */
async function soumettreBon(stock: Page): Promise<{ url: string; reference: string }> {
  const url = await creerBonEntree(stock, 'E2E-ABANDON', 1);
  const reference = (await ecran(stock).getByTestId('piece-numero').textContent())?.trim() ?? '';
  expect(reference).toMatch(/^BROUILLON-/);
  await ecran(stock).getByTestId('bon-soumettre').click();
  await stock.getByTestId('confirm-dialog-confirmer').click();
  await expect(ecran(stock).getByTestId('piece-statut')).toHaveText('Soumis');
  return { url, reference };
}

test('bon soumis : la cloche de la Directrice s’allume en direct, la notification mène au bon et se lit', async ({ page, browser }) => {
  test.setTimeout(150_000);
  await seConnecter(page, COMPTES.directrice);
  // Panneau ouvert avant la soumission : les notifications doivent y entrer sans recharger la page.
  await page.getByTestId('cloche-notifications').click();
  await expect(page.getByTestId('cloche-panneau')).toBeVisible();

  const contexte = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  try {
    const stock = await contexte.newPage();
    await seConnecter(stock, COMPTES.stock);
    const premier = await soumettreBon(stock);
    const second = await soumettreBon(stock);
    expect(second.reference).not.toBe(premier.reference);

    // Outbox (toutes les 2 s), consommateur, puis canal APP : quelques secondes.
    const notificationDe = (reference: string) => page.getByTestId('cloche-notification').filter({ hasText: reference });
    for (const bon of [premier, second]) {
      await expect(notificationDe(bon.reference)).toBeVisible({ timeout: 30_000 });
      await expect(notificationDe(bon.reference)).toHaveAttribute('data-lue', 'non');
      await expect(notificationDe(bon.reference)).toContainText('attend validation');
    }
    await expect(page.getByTestId('cloche-nombre')).toBeVisible();

    // La notification du premier bon mène au bon et se lit ; celle du second reste non lue.
    await notificationDe(premier.reference).click();
    await expect(page).toHaveURL(new URL(premier.url).pathname);
    await page.getByTestId('cloche-notifications').click();
    await expect(notificationDe(premier.reference)).toHaveAttribute('data-lue', 'oui');
    await expect(notificationDe(second.reference)).toHaveAttribute('data-lue', 'non');
    await expect(page.getByTestId('cloche-nombre')).toBeVisible();

    // « Tout marquer comme lu » : actif tant qu'il reste une non lue, puis plus rien à lire.
    await expect(page.getByTestId('cloche-tout-lu')).toBeEnabled();
    await page.getByTestId('cloche-tout-lu').click();
    await expect(notificationDe(second.reference)).toHaveAttribute('data-lue', 'oui');
    await expect(page.getByTestId('cloche-nombre')).toHaveCount(0);
    await expect(page.getByTestId('cloche-notification').and(page.locator('[data-lue="non"]'))).toHaveCount(0);
    await expect(page.getByTestId('cloche-tout-lu')).toBeDisabled();
  } finally {
    await contexte.close();
  }
});
