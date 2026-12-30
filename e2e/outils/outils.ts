import { APIRequestContext, expect, Locator, Page, Response } from '@playwright/test';
import { MongoClient } from 'mongodb';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const env = require('./environnement.cjs');

const reglages = env.chargerEnvironnement();

/**
 * Comptes d'essai créés par le backend (`E2eComptesSeed`, profil Spring `e2e`, 1g) :
 * - `directrice` : DIRECTION + ADMIN (l'ex-super-admin : tout en lecture, validations, paramètres) ;
 * - `stock` : contrôleur de stock, droits d'avant 1g convertis (saisie des bons, inventaires) ;
 * - `limite` : catalogue et état du stock seulement, **sans PRIX_ACHAT** (champ masqué) ;
 * - `admin` : ADMIN seul (ne peut attribuer ni ADMIN ni DIRECTION).
 * `E2E_SUPERADMIN_PASSWORD` pour la Directrice, `E2E_STOCK_PASSWORD` pour les autres.
 */
export const COMPTES = {
  directrice: { email: 'directrice@e2e.pointic.test', motDePasse: process.env['E2E_SUPERADMIN_PASSWORD'] ?? '' },
  /**
   * Second facteur (1k, `E2eSecuriteSeed`, profil e2e en double authentification active) :
   * `securite` (COMPTABLE) pour la réussite et le renvoi, `verrou` (CAISSIER) pour les trois codes
   * faux ; la Directrice et `finances` passent aussi l'étape du code (voir `seConnecter`).
   */
  securite: { email: 'securite@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  verrou: { email: 'verrou@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  stock: { email: 'stock@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  limite: { email: 'limite@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  admin: { email: 'admin@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  /** Responsable RH (1d, `E2eReferentielsSeed`) : fiches du Personnel, cas à trancher. */
  rh: { email: 'rh@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  /**
   * Chargée de formation (1d-2, `E2eConvergenceSeed`) : Responsable RH dont le compte est relié à
   * la fiche « Ndeye Sarr » (évaluateur, validateur et contrôleur pris de cette fiche).
   */
  formation: { email: 'formation@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  /**
   * Technicienne qualité (1d-2, `E2eConvergenceSeed`) : compte relié à la fiche « Awa Fall » (E2E-Q01),
   * SAISIE sur le contrôle qualité chimie et le matériel Terrain, LECTURE sur les lots.
   */
  qualite: { email: 'qualite@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  /**
   * Prestataire catalogue (1e, `E2eArticlesSeed`) : compte EXTERNE, SAISIE sur les matières premières
   * chimie et le phyto Terrain (fiche MP et produit phyto créés depuis un article).
   */
  articles: { email: 'articles@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  /** Responsable Commercial (1f, `E2eTiersSeed`) : clients et contrats clients en entier, **sans CA_SITES**. */
  commercial: { email: 'commercial@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
  /** Responsable Finances (1f, `E2eTiersSeed`) : fournisseurs en entier. */
  finances: { email: 'finances@e2e.pointic.test', motDePasse: process.env['E2E_STOCK_PASSWORD'] ?? '' },
} as const;

/** URL du backend d'essai (profil e2e), pour les appels d'API directs d'un parcours. */
export const URL_BACKEND: string = reglages.urlBackend;

/** Numéros de sécurité du jeu 9108 (`E2eSecuriteSeed`), par e-mail de compte. */
export const TELEPHONES: Record<string, string> = {
  'directrice@e2e.pointic.test': '+221770009901',
  'finances@e2e.pointic.test': '+221770009902',
  'securite@e2e.pointic.test': '+221770009903',
  'verrou@e2e.pointic.test': '+221770009904',
};

/**
 * Dernier code de connexion reçu par `compte` (lot 1 / 1k) : lu dans les SMS du fournisseur
 * factice (`GET /api/developpement/sms`, `parametres.journaux`, jamais en production), avec le
 * compte `admin` (ADMIN seul, sans second facteur). `apres` écarte les SMS plus anciens (renvoi).
 */
export async function codeRecu(request: APIRequestContext, email: string, apres?: string): Promise<string> {
  const numero = TELEPHONES[email];
  expect(numero, `numéro de sécurité de ${email}`).toBeTruthy();
  const connexion = await request.post(`${URL_BACKEND}/api/login`,
    { data: { email: COMPTES.admin.email, password: COMPTES.admin.motDePasse } });
  expect(connexion.status(), 'connexion du compte admin (lecture des SMS)').toBe(200);
  const { token } = (await connexion.json()) as { token: string };
  let code = '';
  await expect(async () => {
    const r = await request.get(`${URL_BACKEND}/api/developpement/sms`, {
      params: { numero }, headers: { Authorization: `Bearer ${token}` },
    });
    expect(r.status()).toBe(200);
    const messages = (await r.json()) as { id: string; message: string }[];
    const dernier = messages[0];
    expect(dernier, `SMS reçu par ${numero}`).toBeTruthy();
    expect(dernier.id, 'nouveau SMS').not.toBe(apres);
    code = /(\d{6})/.exec(dernier.message)?.[1] ?? '';
    expect(code).toMatch(/^\d{6}$/);
  }).toPass({ timeout: 10_000 });
  return code;
}

/** Identifiant du dernier SMS reçu par `email` (pour attendre un renvoi), `undefined` sinon. */
export async function dernierSms(request: APIRequestContext, email: string): Promise<string | undefined> {
  const connexion = await request.post(`${URL_BACKEND}/api/login`,
    { data: { email: COMPTES.admin.email, password: COMPTES.admin.motDePasse } });
  const { token } = (await connexion.json()) as { token: string };
  const r = await request.get(`${URL_BACKEND}/api/developpement/sms`, {
    params: { numero: TELEPHONES[email] }, headers: { Authorization: `Bearer ${token}` },
  });
  return ((await r.json()) as { id: string }[])[0]?.id;
}

/**
 * Jeton d'accès d'un compte d'essai par l'API, étape du code comprise (202, lot 1 / 1k), pour
 * vérifier une réponse du serveur sans passer par l'écran.
 */
export async function jetonApi(request: APIRequestContext, compte: { email: string; motDePasse: string }): Promise<string> {
  const reponse = await request.post(`${URL_BACKEND}/api/login`, { data: { email: compte.email, password: compte.motDePasse } });
  if (reponse.status() === 202) {
    const { defi } = (await reponse.json()) as { defi: string };
    const code = await codeRecu(request, compte.email);
    const second = await request.post(`${URL_BACKEND}/api/login/deuxieme-facteur`, { data: { defi, code } });
    expect(second.status(), `second facteur de ${compte.email}`).toBe(200);
    return ((await second.json()) as { token: string }).token;
  }
  expect(reponse.status(), `connexion de ${compte.email}`).toBe(200);
  return ((await reponse.json()) as { token: string }).token;
}

/**
 * Suite d'une connexion par écran : 200 = session ouverte ; 202 (1k) = étape du code, le code est
 * lu dans les SMS factices puis saisi comme un utilisateur.
 */
async function terminerConnexion(page: Page, reponse: Response, email: string): Promise<void> {
  if (reponse.status() === 202) {
    const code = await codeRecu(page.request, email);
    await page.getByTestId('connexion-code').fill(code);
    const [second] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/login/deuxieme-facteur') && r.request().method() === 'POST'),
      page.getByTestId('connexion-code-valider').click(),
    ]);
    expect(second.status(), `second facteur de ${email}`).toBe(200);
  } else {
    expect(reponse.status(), `connexion de ${email}`).toBe(200);
  }
  await expect(page).toHaveURL(/\/admin\//);
}

/** Fiche du Personnel sans compte du jeu d'essai, d'où la Directrice crée un compte. */
export const EMAIL_RECRUE = 'recrue@e2e.pointic.test';

/** Exercice de numérotation : année civile, heure de Dakar (UTC+0 toute l'année). */
export const EXERCICE = new Date().getUTCFullYear();

export const ROUTES = {
  bonsEntree: '/admin/stock-v2/controle-mouvements/bons-entree',
  bonsSortie: '/admin/stock-v2/controle-mouvements/bons-sortie',
  inventaires: '/admin/stock-v2/stocks-approvisionnement/inventaires',
  produits: '/admin/stock-v2/stocks-approvisionnement/produits',
  dashboard: '/admin/exploitation-v2/dashboard',
  securite: '/admin/parametres/securite',
  pageParDefaut: '/admin/page-par-defaut-apres-login',
  comptes: '/admin/parametres/comptes',
  profils: '/admin/parametres/profils',
  journalAcces: '/admin/parametres/journal-acces',
  rapprochementComptes: '/admin/parametres/rapprochement-comptes',
  casATrancher: '/admin/rh/gestion-du-personnel/cas-a-trancher',
  ficheEmploye: '/admin/rh/gestion-du-personnel/dossier-employe/fiche',
  modifierEmploye: '/admin/rh/gestion-du-personnel/dossier-employe/modifier',
  alertesTerrain: '/admin/exploitation-v2/terrain/alertes',
  sanctions: '/admin/rh/developpement-rh/sanctions',
  evaluations: '/admin/rh/developpement-rh/evaluations',
  grillesEvaluation: '/admin/rh/developpement-rh/evaluations/grilles',
  formations: '/admin/rh/developpement-rh/formations',
  besoinsFormation: '/admin/rh/developpement-rh/formations/besoins',
  sessionsFormation: '/admin/rh/developpement-rh/formations/sessions',
  bulletins: '/admin/rh/paie/historique',
  fichiersAVerifier: '/admin/parametres/fichiers-a-verifier',
  controlesChimie: '/admin/exploitation-v2/production-chimie/controles',
  maintenanceMateriel: '/admin/exploitation-v2/terrain/materiel/maintenance',
  materiel: '/admin/exploitation-v2/terrain/materiel',
  nouveauMateriel: '/admin/exploitation-v2/terrain/materiel/nouveau',
  produitsPhyto: '/admin/exploitation-v2/terrain/phytosanitaire/produits',
  nouvelleMatiere: '/admin/exploitation-v2/production-chimie/matieres-premieres/nouvelle',
  nouveauProduit: '/admin/stock-v2/stocks-approvisionnement/produits/nouveau',
  magasins: '/admin/stock-v2/stocks-approvisionnement/magasins',
  casATrancherArticles: '/admin/stock-v2/stocks-approvisionnement/cas-a-trancher',
  clients: '/admin/commercial/clients',
  contratsClients: '/admin/commercial/contrats',
  fournisseurs: '/admin/finances/fournisseurs',
  casATrancherClients: '/admin/commercial/cas-a-trancher',
  casATrancherFournisseurs: '/admin/finances/cas-a-trancher',
  grilleSalariale: '/admin/rh/paie/grille-salariale',
  casATrancherGrille: '/admin/rh/paie/grille-salariale/cas-a-trancher',
};

/**
 * Choisit une fiche du Personnel dans un `app-selecteur-agent` (1d-2) : frappe dans le champ du
 * sélecteur repéré par `conteneur`, attend la réponse du référentiel, clique le résultat qui
 * porte `matricule`.
 */
export async function choisirFiche(page: Page, conteneur: string, recherche: string, matricule: string): Promise<void> {
  const selecteur = ecran(page).getByTestId(conteneur);
  const champ = selecteur.getByTestId('selecteur-agent-recherche');
  const resultat = selecteur.getByTestId('selecteur-agent-resultat').filter({ hasText: matricule });
  // En modification, le sélecteur relit la personne déjà choisie (GET /api/referentiels/employes/{id})
  // et réécrit son nom dans le champ quand la réponse arrive : si c'est après l'effacement, la
  // saisie s'ajoute derrière (« Ndeye SarrNdeye »). On attend donc la recherche elle-même (`q=`),
  // on vérifie que le champ porte bien le texte tapé, et on recommence sinon.
  await expect(async () => {
    await champ.fill('');
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/referentiels/employes?') && r.url().includes('q=')
        && r.request().method() === 'GET' && r.status() === 200, { timeout: 5_000 }),
      champ.pressSequentially(recherche),
    ]);
    await expect(champ).toHaveValue(recherche, { timeout: 1_000 });
    await expect(resultat).toHaveCount(1, { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await resultat.dispatchEvent('mousedown');
  await expect(selecteur.getByTestId('selecteur-agent-resultat')).toHaveCount(0);
}

/**
 * Zone de contenu de l'espace admin (le `<main>` de la sidebar, seule sortie de routeur depuis
 * 1c). Les écrans y sont cherchés ; les boîtes de dialogue (overlay Material), le menu et la
 * déconnexion restent cherchés dans toute la page.
 */
export function ecran(page: Page): Locator {
  return page.getByTestId('contenu');
}

/** Connexion par le formulaire de l'accueil, comme un utilisateur ; attend l'arrivée dans l'espace admin. */
export async function seConnecter(page: Page, compte: { email: string; motDePasse: string }): Promise<void> {
  await page.goto('/');
  await page.getByTestId('accueil-admin').click();
  await page.getByTestId('connexion-email').fill(compte.email);
  await page.getByTestId('connexion-mot-de-passe').fill(compte.motDePasse);
  // Première requête après le démarrage du backend : JVM froide, elle peut dépasser l'attente
  // par défaut. On attend la réponse elle-même (et non une durée fixe), puis on vérifie son statut.
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/login') && r.request().method() === 'POST', { timeout: 30_000 }),
    page.getByTestId('connexion-valider').click(),
  ]);
  await terminerConnexion(page, reponse, compte.email);
}

/**
 * Connexion par la page `/super-admin-login` (celle où renvoie une session expirée) ; attend
 * l'arrivée dans l'espace admin.
 */
export async function seConnecterParSuperAdminLogin(page: Page, compte: { email: string; motDePasse: string }): Promise<void> {
  await page.goto('/super-admin-login');
  await page.getByTestId('super-admin-email').fill(compte.email);
  await page.getByTestId('super-admin-mot-de-passe').fill(compte.motDePasse);
  const [reponse] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/login') && r.request().method() === 'POST', { timeout: 30_000 }),
    page.getByTestId('super-admin-valider').click(),
  ]);
  await terminerConnexion(page, reponse, compte.email);
}

/** Capture pleine page en 360 px de large (Android d'entrée de gamme, CDC §14), puis retour au viewport d'origine. */
export async function capture360(page: Page, nom: string): Promise<void> {
  const origine = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.screenshot({ path: `e2e-resultats/captures-360/${nom}.png`, fullPage: true, animations: 'disabled' });
  if (origine) await page.setViewportSize(origine);
}

/**
 * Choisit une entrée dans un sélecteur autocomplete (site ou produit) du module Stock.
 * Le sélecteur de site charge sa liste une fois puis filtre localement : une saisie arrivée avant
 * ce chargement ne montre rien. On retape donc la recherche jusqu'à voir l'option (attente sur
 * l'état de l'écran, sans pause fixe).
 */
export async function choisirDansSelecteur(selecteur: Locator, recherche: string, libelle: string | RegExp): Promise<void> {
  const champ = selecteur.getByTestId('selecteur-recherche');
  const option = selecteur.getByTestId('selecteur-option').filter({ hasText: libelle }).first();
  await expect(async () => {
    await champ.fill('');
    await champ.pressSequentially(recherche);
    await expect(option).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await option.click();
}

/** Ouvre la boîte de confirmation générique et confirme. */
export async function confirmer(page: Page): Promise<void> {
  await page.getByTestId('confirm-dialog-confirmer').click();
  await expect(page.getByTestId('confirm-dialog-confirmer')).toBeHidden();
}

/** Quantité en stock d'un article, lue dans la liste des produits (colonne Stock). */
export async function stockAffiche(page: Page, code: string): Promise<number> {
  await page.goto(ROUTES.produits);
  await ecran(page).getByTestId('produits-recherche').fill(code);
  const ligne = ecran(page).getByTestId(`produit-${code}`);
  await expect(ligne).toHaveCount(1);
  const cellule = ligne.getByTestId('produit-stock');
  const texte = (await cellule.innerText()).replace(/\s/g, ' ');
  const m = /(-?[\d  ]+(?:,\d+)?)/.exec(texte);
  if (!m) throw new Error(`Stock illisible pour ${code} : « ${texte} »`);
  return Number(m[1].replace(/[\s  ]/g, '').replace(',', '.'));
}

/** Attend que la colonne Stock affiche la quantité attendue (la liste se recharge après la recherche). */
export async function attendreStock(page: Page, code: string, attendu: number): Promise<void> {
  await expect.poll(() => stockAffiche(page, code), { timeout: 15_000 }).toBe(attendu);
}

/** Lecture directe d'un compteur de numérotation (collection compteurs_pieces), pour vérifier qu'aucun numéro n'est consommé. */
export async function compteurPieces(type: string): Promise<number> {
  env.verifierBaseEssai(reglages.base);
  const client = new MongoClient(reglages.mongoUri);
  try {
    await client.connect();
    const doc = await client.db(reglages.base).collection('compteurs_pieces')
      .findOne({ _id: `${type}-${EXERCICE}` as never });
    return Number((doc as { compteur?: number } | null)?.compteur ?? 0);
  } finally {
    await client.close();
  }
}

/**
 * Choisit un article dans un `app-selecteur-article` (1e) repéré par son `testId` : frappe la
 * recherche jusqu'à voir le résultat qui porte `code` (sans pause fixe), puis le sélectionne.
 */
export async function choisirArticle(conteneur: Locator, testId: string, recherche: string, code: string): Promise<void> {
  const champ = conteneur.getByTestId(`${testId}-recherche`);
  const resultat = conteneur.getByTestId(`${testId}-resultat`).filter({ hasText: code }).first();
  await expect(async () => {
    await champ.fill('');
    await champ.pressSequentially(recherche);
    await expect(resultat).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await resultat.dispatchEvent('mousedown');
}

/**
 * Ouvre une fenêtre (dialogue, panneau ou zone de motif) en cliquant `bouton` jusqu'à ce que
 * `fenetre` soit visible, sans attente fixe. Un clic tombé pendant que la liste se redessine
 * (squelette de chargement, réponse d'une recherche après le délai de frappe) est perdu : sans
 * cette vérification, le parcours attendait le champ du motif jusqu'au délai du test
 * (instabilités du 16/12 en 1e et du 30/12 sur `referentiel-fournisseur`). Le bouton n'est recliqué
 * que si la fenêtre n'est pas ouverte, jamais pour la refermer.
 */
export async function ouvrirFenetre(bouton: Locator, fenetre: Locator): Promise<void> {
  await expect(async () => {
    if (!(await fenetre.isVisible())) await bouton.click({ timeout: 5_000 });
    await expect(fenetre).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
}

/**
 * Boîte « Désactiver » commune (`desactivation-dialog`, motif ≥ 10 caractères), sans attente fixe :
 *  1. fenêtre ouverte par `ouvrirFenetre` (clic répété tant qu'elle ne s'ouvre pas) ;
 *  2. motif saisi puis relu dans le champ ;
 *  3. bouton de confirmation actif (motif valide), clic, fenêtre fermée.
 * Sert à toute action motivée qui ouvre cette boîte : désactiver, réformer, retirer, annuler une version.
 */
export async function desactiverAvecMotif(page: Page, motif: string, bouton: Locator): Promise<void> {
  const fenetre = page.getByRole('dialog').filter({ has: page.getByTestId('desactivation-motif') });
  await ouvrirFenetre(bouton, fenetre);

  const champ = fenetre.getByTestId('desactivation-motif');
  await expect(champ).toBeEditable();
  await expect(async () => {
    await champ.fill(motif);
    await expect(champ).toHaveValue(motif, { timeout: 1_000 });
  }).toPass({ timeout: 10_000 });

  const confirmer = fenetre.getByTestId('desactivation-confirmer');
  await expect(confirmer).toBeEnabled();
  await confirmer.click();
  await expect(fenetre).toBeHidden();
}

/**
 * Parties JSON d'un envoi multipart. Chromium ne transmet pas à Playwright le contenu d'un Blob
 * (`postData()` / `postDataBuffer()` reviennent vides) : la page note donc elle-même le texte de
 * chaque partie Blob ajoutée à un FormData. À appeler avant la navigation (script d'initialisation).
 */
export async function capturerPartiesMultipart(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const fenetre = window as unknown as { __partiesMultipart: Record<string, string> };
    fenetre.__partiesMultipart = {};
    const ajouter = FormData.prototype.append;
    FormData.prototype.append = function (this: FormData, nom: string, valeur: string | Blob, fichier?: string) {
      if (valeur instanceof Blob && !(valeur instanceof File)) {
        void valeur.text().then(texte => { fenetre.__partiesMultipart[nom] = texte; });
      }
      return fichier === undefined ? ajouter.call(this, nom, valeur) : ajouter.call(this, nom, valeur as Blob, fichier);
    } as typeof FormData.prototype.append;
  });
}

/** Objet JSON de la dernière partie multipart `nom` envoyée (voir capturerPartiesMultipart). */
export async function partieMultipart(page: Page, nom: string): Promise<Record<string, unknown>> {
  const texte = await page.evaluate(n =>
    (window as unknown as { __partiesMultipart?: Record<string, string> }).__partiesMultipart?.[n], nom);
  expect(texte, `partie multipart « ${nom} » non capturée`).toBeTruthy();
  return JSON.parse(texte as string) as Record<string, unknown>;
}
