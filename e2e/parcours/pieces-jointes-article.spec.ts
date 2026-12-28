import { expect, test } from '@playwright/test';
import { capture360, COMPTES, desactiverAvecMotif, ecran, ROUTES, seConnecter } from '../outils/outils';
import { estDepot, fichier, pdf } from './fichiers';

/**
 * Lot 1 / 1i : pièces jointes de l'article (`app-pieces-jointes`, propriétaire ARTICLE, pièces
 * libres AUTRE). La photo et la fiche technique reprises par la 0055 (jeu 9107) sont listées sans
 * action : elles se changent depuis le formulaire de l'article. Une pièce libre se dépose, se voit,
 * se télécharge avec le jeton, se remplace (l'ancienne passe en « Remplacé ») et se retire avec un
 * motif (elle reste dans l'historique) ; rien n'est supprimé.
 */

const FICHE = `${ROUTES.produits}/e2e-article-materiel`;

test('une pièce libre de l\'article se dépose, se voit, se télécharge, se remplace et se retire', async ({ page }) => {
  await seConnecter(page, COMPTES.stock);
  await page.goto(FICHE);
  const bloc = ecran(page).getByTestId('pieces-jointes-article');
  await expect(bloc).toBeVisible();

  // Reprises de la 0055 : listées, sans remplacement ni retrait ici
  const photo = bloc.getByTestId('pieces-jointes-article-ligne').filter({ hasText: 'autolaveuse.png' });
  await expect(photo).toHaveCount(1);
  await expect(photo.getByTestId('pieces-jointes-article-retirer')).toHaveCount(0);
  await expect(bloc.getByTestId('pieces-jointes-article-regles')).toContainText('Mo');

  // Dépôt
  const depot = page.waitForResponse(estDepot);
  await bloc.getByTestId('pieces-jointes-article-champ').setInputFiles(fichier('notice.pdf', 'application/pdf', pdf('Notice essai')));
  expect((await depot).status()).toBe(201);
  const notice = bloc.getByTestId('pieces-jointes-article-ligne').filter({ hasText: 'notice.pdf' });
  await expect(notice).toHaveCount(1);
  await expect(notice).toHaveAttribute('data-statut', 'ACTIF');

  // Aperçu (PDF) puis téléchargement, tous deux lus avec le jeton
  await notice.getByTestId('pieces-jointes-article-apercu').click();
  await expect(bloc.getByTestId('pieces-jointes-article-apercu-pdf')).toBeVisible();
  await capture360(page, '1i-01-pieces-jointes-article');
  await bloc.getByTestId('pieces-jointes-article-fermer-apercu').click();
  await expect(bloc.getByTestId('pieces-jointes-article-zone-apercu')).toHaveCount(0);
  const [telechargement] = await Promise.all([
    page.waitForEvent('download'),
    notice.getByTestId('pieces-jointes-article-telecharger').click(),
  ]);
  expect(telechargement.suggestedFilename()).toBe('notice.pdf');

  // Remplacement : la nouvelle version prend la place, l'ancienne reste dans l'historique
  const remplacement = page.waitForResponse(r => r.url().includes('/remplacer') && r.request().method() === 'POST');
  await notice.getByTestId('pieces-jointes-article-champ-remplacer')
    .setInputFiles(fichier('notice-v2.pdf', 'application/pdf', pdf('Notice essai, version 2')));
  expect((await remplacement).status()).toBe(200);
  const v2 = bloc.getByTestId('pieces-jointes-article-ligne').filter({ hasText: 'notice-v2.pdf' });
  await expect(v2).toHaveCount(1);
  await expect(bloc.getByTestId('pieces-jointes-article-ligne').filter({ hasText: 'notice.pdf' }).filter({ hasNotText: 'notice-v2' }))
    .toHaveCount(0);

  // Retrait motivé
  await desactiverAvecMotif(page, 'Notice remplacée par le fournisseur', v2.getByTestId('pieces-jointes-article-retirer'));
  await expect(v2).toHaveCount(0);

  // Historique : rien n'a disparu
  await bloc.getByTestId('pieces-jointes-article-historique').click();
  await expect(bloc.getByTestId('pieces-jointes-article-ligne').filter({ hasText: 'notice-v2.pdf' }))
    .toHaveAttribute('data-statut', 'RETIRE');
  await expect(bloc.getByTestId('pieces-jointes-article-ligne').filter({ hasText: 'notice.pdf' }).filter({ hasNotText: 'notice-v2' }))
    .toHaveAttribute('data-statut', 'REMPLACE');
});
