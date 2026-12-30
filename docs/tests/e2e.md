# Essais de bout en bout (Playwright)

Sous-branche `refonte/v3-outillage` (26/11/2026). Les essais pilotent un vrai navigateur (Chromium) sur l'application complète : backend Spring et front Angular, qui tournent sur le poste, avec une base MongoDB dédiée. Ils remplacent les essais manuels des sous-branches. Compte rendu de la mise en place : `docs/refonte/outillage.md` du dépôt backend.

> **Règle de la refonte.** Toute sous-branche qui modifie un écran ajoute ou met à jour ses parcours e2e ; `npm run e2e` est vert avant de déclarer une sous-branche terminée.

## 1. Prérequis (une fois par poste)

| Quoi | Pourquoi |
|---|---|
| MongoDB local en **replica set** `rs0` sur `localhost:27017` (service Windows MongoDB, ou `docker compose -f docker-compose.dev.yml up -d` dans le backend) | transactions du backend (lot 1 / 1a) |
| JDK 21 (`java` dans le PATH) ; dépôt backend à côté du front (`../Pointage-Cleanic-Backend`, sinon `E2E_BACKEND_DIR`) | le lanceur construit le jar du backend (`gradlew bootJar`) puis le démarre |
| `npm ci` puis `npx playwright install chromium` | navigateur des essais |
| `e2e/.env.e2e` (copie de `e2e/.env.e2e.example`, **non suivie par git**) | mots de passe des comptes d'essai (`E2E_SUPERADMIN_PASSWORD` pour la Directrice, `E2E_STOCK_PASSWORD` pour les autres) |

`e2e/.env.e2e` :

```properties
E2E_SUPERADMIN_PASSWORD=<valeur de votre choix>
E2E_STOCK_PASSWORD=<valeur de votre choix>
```

Ce ne sont pas des secrets de production : le backend crée ces comptes avec ces mots de passe dans la base d'essai à chaque lancement. Ils ne sont jamais écrits en dur, ni dans le code ni dans les tests.

**Mémoire.** Le poste de développement n'a que 8 Go. `ng serve` (≈ 700 Mo), un démon Gradle, le backend, MongoDB et Docker ne tiennent pas ensemble : lors de la mise en place, la JVM et le service MongoDB sont tombés faute de mémoire. D'où les choix du lanceur : jar construit d'abord, Gradle arrêté ensuite, front servi en statique, tas du backend limité à 640 Mo. Avant un lancement, fermez ce qui n'est pas utile (`./gradlew --stop` dans le backend, IDE, conteneurs Docker inutiles).

## 2. Lancement

```bash
npm run e2e                                   # toute la suite
npm run e2e -- parcours/inventaire.spec.ts    # un parcours (chemin relatif à e2e/)
npm run e2e -- --headed                       # en voyant le navigateur
npm run e2e:rapport                           # rapport HTML du dernier lancement
npm run e2e:serve                             # front e2e en ng serve (rechargement à chaud), réutilisé par npm run e2e
E2E_JOURNAL_SERVEURS=1 npm run e2e            # affiche aussi la sortie du backend et du front
```

### Vérification d'un passage (consigne du 15/12)

Avant chaque demande de lancement (« e2e à lancer »), annoncer **le nombre total de parcours attendus et la liste des fichiers**, relevés par :

```bash
npx playwright test --list      # dernière ligne : « Total: N tests in F files »
```

Un passage ne compte que si **son résumé atteint ce total** : « N passed », sans parcours échoué, ignoré (`skipped`) ni instable (`flaky`). Un passage plus court (un fichier, un filtre `-g`, un arrêt en cours) ne compte pas, même vert. « Vert trois fois de suite » = trois résumés « N passed » consécutifs sur le même code. Ne jamais écrire « verts » dans un compte rendu sans ces résumés. Origine : les correctifs e2e de 1d-2 (backend `docs/refonte/correctifs-e2e-1d2.md`), où 4 parcours annoncés verts ne pouvaient pas passer.

`npm run e2e` (`e2e/lancer.mjs`) :

1. lit `e2e/.env.e2e` (une variable d'environnement déjà définie l'emporte) ;
2. refuse de continuer si le port **8089** est pris : le backend d'essai est toujours démarré neuf ;
3. **supprime la base `cleanic_e2e`** (garde-fou : le nom doit contenir `e2e` ; jamais la base `cleanic` de développement) ;
4. construit le **jar du backend** (`gradlew bootJar --no-daemon`, ≈ 45 s) ;
5. construit le **front d'essai** (`ng build --configuration e2e` → `dist/e2e`, ≈ 2 à 3 min), **seulement si `src/`, `angular.json` ou `package-lock.json` ont changé** depuis le dernier build, et si aucun front ne tourne déjà sur le port 4300 ;
6. lance `playwright test`, qui :
   - démarre le **front** : serveur statique `e2e/outils/serveur-front.mjs` sur `http://127.0.0.1:4300` (retour à `index.html` pour les routes Angular), ou **réutilise** le front déjà servi sur ce port (par exemple `npm run e2e:serve` pendant l'écriture d'un parcours) ;
   - démarre le **backend** (`java -Xmx640m -jar …`, profil Spring `e2e`, port 8089, base `cleanic_e2e`), avec un secret JWT aléatoire propre au lancement ;
   - attend que chacun réponde (aucune attente fixe), puis joue les parcours un par un.

**Écart avec la demande initiale** : le front n'est pas servi par `ng serve` mais par un build statique, faute de mémoire (voir ci-dessus) ; `ng serve` reste possible (`npm run e2e:serve`) et il est réutilisé s'il tourne. Le backend, lui, est toujours démarré neuf, pour que son jeu de départ corresponde à la base remise à zéro.

Le profil `e2e` crée le jeu de départ par Mongock (ChangeUnits `9101`, `9102`, `9103` (1d), `9104` (1d-2), `9105` (1e) et `9106` (1f), `@Profile("e2e")`, sur le modèle du profil `demo`) :

| Donnée | Valeur |
|---|---|
| Directrice (DIRECTION + ADMIN, l'ex-super-admin, 1g) | `directrice@e2e.pointic.test` / `E2E_SUPERADMIN_PASSWORD` |
| Compte Stock | `stock@e2e.pointic.test` / `E2E_STOCK_PASSWORD` (profil `E2E-STOCK` : droits d'avant 1g d'un contrôleur de stock, tous les `stock.*`, rien d'autre) |
| Compte limité (1g) | `limite@e2e.pointic.test` / `E2E_STOCK_PASSWORD` (profil `E2E-LIMITE` : catalogue en saisie, état du stock en lecture, **sans PRIX_ACHAT**) |
| ADMIN désigné (1g) | `admin@e2e.pointic.test` / `E2E_STOCK_PASSWORD` (profil ADMIN seul : ne peut attribuer ni ADMIN ni DIRECTION) |
| Fiche du Personnel sans compte (1g) | `recrue@e2e.pointic.test` (matricule `E2E-0001`) |
| Site | « Site d'essai E2E » (`E2E-SITE`) |
| Responsable RH (1d) | `rh@e2e.pointic.test` / `E2E_STOCK_PASSWORD` (profil RESPONSABLE_RH : fiches du Personnel, cas à trancher) |
| Sites avec GPS (1d) | « Siège essai » (`e2e-site-1`, `E2E-S1`) et « Entrepôt essai » (`e2e-site-2`, `E2E-S2`) |
| Agents Exploitation (1d) | Moussa Diop (`e2e-dossier-agent-1`, `E2E-A01`, fiche complète, Siège essai, supérieur : fiche de la Directrice) ; Aminata Fall (`E2E-A02`, Entrepôt essai) |
| Chargée de formation (1d-2) | `formation@e2e.pointic.test` / `E2E_STOCK_PASSWORD` : profil RESPONSABLE_RH, compte **relié** à la fiche « Ndeye Sarr » (`e2e-dossier-formatrice`, `E2E-RH01`) ; évaluatrice, validatrice et contrôleuse prises de cette fiche |
| Technicienne qualité (1d-2) | `qualite@e2e.pointic.test` / `E2E_STOCK_PASSWORD` : profil `E2E-QUALITE-MATERIEL` (SAISIE sur `productionChimie.controleQualite` et `terrain.materiel`, LECTURE sur `productionChimie.lots`), compte **relié** à la fiche « Awa Fall » (`e2e-dossier-qualite`, `E2E-Q01`) ; contrôleuse chimie par défaut |
| Développement RH et paie (1d-2) | formation interne `e2e-formation-interne` (formatrice : Ndeye Sarr), session planifiée `e2e-session-formation`, grille d'évaluation active `e2e-grille-evaluation` (2 critères), bulletin brouillon `e2e-bulletin-agent-1` de Moussa Diop ; lot `LOT-E2E-0001` à contrôler ; matériel `E2E-MAT-1` |
| Alerte escaladée (1d) | `e2e-alerte-direction` : absence d'Aminata Fall, niveau Direction générale, destinataire la Directrice |
| Cas de rapprochement (1d) | comptes à relier `ancien.compta@`, `fatou.ba@`, `chef.equipe@` (reliés par la migration), `sans.fiche@`, `khady.faye@` (critères contradictoires), `m.sow@` (plusieurs fiches) ; doublons « même téléphone » (Ndiaye, `E2E-T01`/`T02`) et « même nom et date de naissance » (Kane, `E2E-D01`/`D02`) ; deux anciennes fiches legacy sans lien sûr (rapprochement faible, orpheline). Le seed rejoue les migrations 0031, 0032 et 0034 |
| Articles (un par parcours) et stock initial | `E2E-ENTREE` 0, `E2E-SORTIE` 50, `E2E-ABANDON` 0, `E2E-ANNULATION` 30, `E2E-INVENTAIRE` 20 |
| Prestataire catalogue (1e) | `articles@e2e.pointic.test` / `E2E_STOCK_PASSWORD` : compte **EXTERNE** (date de fin dans un an), profil `E2E-ARTICLES-CHIMIE-PHYTO` (SAISIE sur `productionChimie.matieresPremieres` et `terrain.phytosanitaire`) |
| Référentiel article (1e) | articles libres `E2E-ART-MAT` « Autolaveuse 50 L » (MATERIEL), `E2E-ART-MP` « Tensioactif essai » (MP, KG), `E2E-ART-PHY` « Désherbant essai » (consommable, L) ; magasins `MAG-CENTRAL` et `MAG-ATELIER` (0046) |
| Commercial et Finances (1f) | `commercial@e2e.pointic.test` (RESPONSABLE_COMMERCIAL, **sans CA_SITES**) et `finances@e2e.pointic.test` (RESPONSABLE_FINANCES) / `E2E_STOCK_PASSWORD`, comptes **EXTERNES** |
| Second facteur (1k, jeu 9108) | **double authentification active en profil e2e** (fournisseur factice) : la Directrice (`+221770009901`) et `finances@` (`+221770009902`) passent l'étape du code ; `securite@e2e.pointic.test` (COMPTABLE, `+221770009903`) et `verrou@e2e.pointic.test` (CAISSIER, `+221770009904`) / `E2E_STOCK_PASSWORD`, comptes **EXTERNES** ; limites d'envoi relevées (50 par heure, 100 par 24 h) et délai de renvoi de 3 s (60 s hors e2e ; annoncé par le 202). Le code se lit dans `/api/developpement/sms` avec `admin@` (sans second facteur) : `codeRecu`, `seConnecter` et `jetonApi` le font |
| Tiers (1f) | clients « Client essai Alpha » (CLIENT, NINEA `E2E000000001`) et « Prospect essai Bêta » ; fournisseurs « Fournisseur essai Chimie » (NINEA `E2E000000101`, choisi par les bons d'entrée d'achat) et « Fournisseur essai Matériel » ; les bons de sortie CLIENT désignent « Client essai Alpha » |
| Contrat et grilles (1f) | contrat en brouillon de « Client essai Alpha » sur `E2E-S1` ; grille `E2E-GRILLE` (version en vigueur, revalorisation programmée au mois suivant) ; grille `E2E-GRILLE-REPRISE` (n° IPRES, RIB et banque à trancher, employé actif `E2E-P01`) |
| Cas des tiers (1f) | ouverts par les migrations rejouées : chantiers « Hôtel Essai Teranga » / « Hotel Essai Terenga » (clients proches) ; articles « Nettoyage Pro Dakar » / « Nettoyage Pro Dakar SA » (fournisseurs proches) |
| Cas du catalogue (1e) | ouverts par les migrations rejouées : reclassement proposé de `E2E-BIDON` « Bidon 20 L vide » (consommables → emballages) ; unités `E2E-MONO-1`/`E2E-MONO-2` « Monobrosse essai » sans article (un groupe ; `E2E-MAT-1` en forme un second) ; produit phyto « Herbicide repris » (`E2E-HOM-1`) → article `PHY-E2E-HOM-1` en L, unité à confirmer |

Le front d'essai est servi sur `127.0.0.1:4300`, déjà autorisé par le CORS du backend (motif `http://127.0.0.1:*`) : aucune origine n'a été ajoutée. Il appelle l'API sur **`127.0.0.1:8089`** (et non `localhost`) : depuis 1g, le cookie de rafraîchissement est `SameSite=Strict` et n'est envoyé qu'entre front et API du même site ; avec `localhost`, chaque rechargement perdait la session.

Le dev (backend 8080, front 4200, base `cleanic`) peut tourner en même temps, si la mémoire le permet.

## 3. Parcours couverts (`e2e/parcours/`)

| Fichier | Vérifie |
|---|---|
| `connexion.spec.ts` | connexion de la Directrice, puis tableau de bord, aucun jeton dans `localStorage` (1g) ; déconnexion, espace admin refusé |
| `bon-entree.spec.ts` | création (`BROUILLON-…`, achat chez « Fournisseur essai Chimie » choisi par sa fiche depuis 1f), soumission, validation, puis numéro `BE-<année>-0001` ; stock 0 → 25 |
| `bon-sortie-annulation.spec.ts` | création (destinataire « Client essai Alpha » choisi par sa fiche depuis 1f), validation (`BS-<année>-…`), stock 50 → 40 ; annulation motivée, puis bandeau « annulé » avec le motif, stock rétabli à 50 |
| `abandon-brouillon.spec.ts` | brouillon abandonné, puis bandeau « abandonné », toujours `BROUILLON-…`, compteur `compteurs_pieces` inchangé |
| `motif-trop-court.spec.ts` | motif de 4 puis 9 caractères : message d'erreur, bouton désactivé, pièce restée effective |
| `inventaire.spec.ts` | planification (sélection d'un article), comptage 17 pour 20 avec justification, validation, clôture (`INV-<année>-…`) ; stock 20 → 17 |
| `droits.spec.ts` | le compte Stock arrive sur la page par défaut, ne voit que le menu Stock (et « Congés », l'espace personnel de tout compte) ; `/admin/rh/…` tapée à la main renvoie à la page par défaut |
| `ecran-unique.spec.ts` | la liste des produits n'appelle `GET /api/stock/produits` qu'une fois à son ouverture (une seule sortie de routeur, 1c) |
| `connexion-super-admin.spec.ts` | le compte Stock connecté par `/super-admin-login` voit le menu Stock et pas les autres ; les droits chargés ouvrent les routes Stock (1c) |
| `seuils-stock.spec.ts` | les écrans Stock lisent leurs seuils dans les paramètres du serveur : dormance 6 mois, horizon d'approvisionnement 3, écart d'inventaire 5, surconsommation 30 ; la liste des plafonds se charge (1c) |
| `seuils-et-listes.spec.ts` | « Seuils et listes » (Directrice) : programmer une valeur future puis l'annuler avec un motif ; date d'effet passée refusée ; ajout d'un élément à une liste de choix ; un compte Stock n'a ni le menu ni l'écran (1c) |
| `parametres-dates.spec.ts` | écrans de module datés : barème des congés, escalade Terrain et méthode globale de valorisation programment une version au lendemain, annoncée à l'écran, la valeur du jour restant inchangée ; jour férié créé puis annulé (motif trop court refusé), affiché barré sans action (1c) |
| `comptes-profils.spec.ts` | la Directrice crée un compte depuis la fiche sans compte et lui attribue `E2E-LIMITE` ; un ADMIN désigné qui coche DIRECTION reçoit 403 `RESERVE_DIRECTION`, message affiché, rien ne change ; matrice des profils et aperçu du menu (1g) |
| `masquage.spec.ts` | sans PRIX_ACHAT, le serveur renvoie `prixUnitaire: null` + `_masques` et l'écran affiche « — masqué » ; la Directrice voit le prix (1g) |
| `session.spec.ts` | aucun JWT stocké, rechargement repris par le cookie ; deux onglets rechargés ensemble restent connectés (grâce de 30 s) ; 31 min sans activité (`page.clock`) : déconnexion et message (1g) |
| `journal-acces.spec.ts` | une connexion échouée figure au journal avec l'identifiant masqué ; sans `parametres.journaux`, ni menu ni écran (1g) |
| `rapprochement.spec.ts` | Directrice : `sans.fiche@` passé en accès externe (date de fin exigée), puis listé dans « Traités » ; `m.sow@` relié à l'une des fiches candidates. RH : doublon « même téléphone » rendu à une fiche, sans fusion ; deux anciennes fiches legacy en attente (1d) |
| `affectation-site.spec.ts` | la liste des sites de la fiche vient du référentiel et désigne le site par son identifiant ; changement de site enregistré (`siteId`, nom et `siteAffecte` recalculés par le serveur) (1d) |
| `referentiel-employe.spec.ts` | le compte Stock cherche un employé dans un bon : `/api/referentiels/employes` renvoie téléphone et e-mail à `null` avec `_masques` ; la RH voit les coordonnées sur la fiche (1d) |
| `convergence-identites.spec.ts` | compte de la chargée de formation : sanction, besoin de formation, évaluation complète (auto-évaluation, manager, validation), formation interne, inscription d'un participant, validation du bulletin, supérieur d'une fiche ; changement de statut d'une sanction (PUT `/statut`) et historique disciplinaire (`/historique/{employeId}`) ; chaque requête n'envoie que l'id de la fiche, l'identité revient recopiée par le serveur ; évaluatrice et validatrice = fiche du compte connecté (1d-2) |
| `convergence-qualite-materiel.spec.ts` | compte de la technicienne qualité : contrôle qualité chimie sans contrôleur choisi (contrôleuse = fiche du compte, « Awa Fall » recopiée et affichée sur la fiche du contrôle) ; maintenance programmée avec technicien choisi par recherche (`technicienEmployeId` seul envoyé, `technicienNom` recopié par le serveur) (1d-2) |
| `grilles-evaluation.spec.ts` | compte de la chargée de formation : grille d'évaluation créée (deux critères, somme 100), retrouvée par la recherche, modifiée (la version lue part avec le PUT, version 0 → 1), désactivée avec un motif (motif de 5 caractères : bouton grisé), statut « Désactivée » et motif affichés, puis réactivée ; pas de suppression (correctifs e2e 1d-2) |
| `alerte-escaladee.spec.ts` | la Directrice traite l'alerte escaladée jusqu'à elle, avec un commentaire (dette de 1g, CDC §6.4) (1d) |
| `referentiel-article.spec.ts` | Stock : article MATERIEL créé durable (durée de vie exigée), retrouvé par le filtre de famille, désactivé (motif) puis réactivé, aucun « Supprimer » ; `E2E-SORTIE` en stock refusé (409 `ARTICLE_UTILISE`, message affiché). Prestataire : fiche matière première et produit phyto créés depuis un article (code, nom et unité non envoyés, recopiés par le serveur) (1e) |
| `magasins.spec.ts` | magasins de départ listés ; stock déporté : enregistrement impossible sans site, puis créé ; code déjà pris refusé (409, message) ; désactivation motivée, visible avec « magasins désactivés », réactivation (1e) |
| `materiel-article.spec.ts` | technicienne qualité : unité refusée sans article, puis créée depuis `E2E-ART-MAT` ; réformée (motif) : hors de la liste par défaut, retrouvée par le filtre « Réformé », remise au parc ; unité reprise sans article (`E2E-MAT-1`) signalée à la modification (1e) |
| `cas-a-trancher-articles.spec.ts` | Stock : reclassement du bidon appliqué (famille Emballages dans le catalogue) ; unité du phyto repris corrigée en KG (IGNORER absent), listée dans « Traités » ; groupe « Monobrosse essai » : article créé (CREER, IGNORER absent) (1e) |

| `cas-a-trancher-tiers.spec.ts` | Commercial : les deux hôtels proches fusionnés dans la fiche gardée (la fiche en cause n'est pas proposée), listés dans « Traités » ; Finances : « Nettoyage Pro Dakar » et « … SA » restent distincts ; RH : n° IPRES de la grille reprise → employeur (« employé » absent), RIB → le seul employé rattaché (1f) |
| `contrat-client.spec.ts` | Responsable Commercial : montant masqué (sans CA_SITES), brouillon validé, statut « En cours » et numéro `CTR-<année>-NNNN` ; Directrice : nouveau contrat de « Prospect essai Bêta » avec montant, enregistré puis abandonné (1f) |
| `grille-salariale.spec.ts` | RH : revalorisation programmée annulée avec un motif (version en vigueur sans « Annuler ») ; nouvelle version au 1er d'un mois futur (salaire en lecture hors préparation) ; grille reprise non désactivable (409 `GRILLE_UTILISEE`, message affiché) (1f) |
| `referentiel-client.spec.ts` | Responsable Commercial : client créé avec un code `CLI-` du serveur, retrouvé par la recherche ; raison sociale déjà prise (casse et espaces ignorés) refusée ; prospect désactivé (motif) puis réactivé (1f) |
| `referentiel-fournisseur.spec.ts` | Responsable Finances : fournisseur créé (`FRS-`), NINEA déjà pris refusé ; fournisseur désactivé (motif), visible avec les inactifs, puis réactivé (1f) |
| `pieces-jointes-article.spec.ts` | Stock, fiche de l'article matériel (jeu 9107) : photo et fiche technique reprises listées sans action ; pièce libre PDF déposée (201), aperçu PDF, téléchargement avec le jeton, remplacement (l'ancienne « Remplacé » dans l'historique), retrait motivé (« Retiré » dans l'historique) (1i) |
| `pieces-jointes-employe.spec.ts` | RH, fiche E2E-A02 : document RH repris vu et téléchargé avec le jeton ; « Autres pièces » : pièce libre du jeu listée, image déposée et vue ; fiche sanction : pièce reprise listée, nouvelle pièce déposée (1i) |
| `fichier-type-refuse.spec.ts` | RH : un texte nommé `.pdf` et annoncé `application/pdf` est refusé par le serveur (415 `TYPE_NON_ADMIS`), message affiché, liste inchangée (1i) |
| `fichiers-droits.spec.ts` | Directrice (LECTURE) : pièces du dossier visibles, ni dépôt, ni remplacement, ni retrait ; Responsable Commercial : liste et contenu refusés par le serveur (403), pas de menu « Fichiers à vérifier » (1i) |
| `fichiers-a-verifier.spec.ts` | RH : ne voit que l'attestation (TYPE_DIVERGENT), la regarde, motif trop court refusé, retrait motivé, listée « Retiré » dans les traités ; Stock : conserve la fiche technique reprise (TYPE_NON_ADMIS), absente de l'écran de la RH (1i) |
| `double-authentification.spec.ts` | aucun jeton dans le 202 ; code reçu par SMS factice puis session ouverte ; renvoi bloqué pendant le délai annoncé (3 s, sans attente fixe) puis nouveau code, l'ancien refusé ; trois codes faux : 423, retour au mot de passe, connexion refusée (423) ; écran « Sécurité et SMS » de la Directrice (fournisseur factice, double authentification effective, SMS de développement) (1k) |
| `notifications.spec.ts` | deux bons d'entrée soumis par le compte Stock : leurs notifications entrent en direct dans la cloche de la Directrice (panneau ouvert) ; la première mène au bon et passe en lue, la seconde reste non lue ; « Tout marquer comme lu », alors actif, la lit et efface la pastille, puis se grise (1k ; correctif du 30/12 : avec une seule notification, déjà lue, le bouton était grisé à bon droit) |

Chaque écran parcouru est aussi capturé en **360 px de large** (Android d'entrée de gamme, CDC §14) dans `e2e-resultats/captures-360/`.

## 4. Ajouter un parcours

1. **Sélecteurs** : ajoutez un attribut `data-testid` à l'élément visé dans le template (`data-testid="bon-valider"`, ou `[attr.data-testid]="'produit-' + p.code"` dans une boucle). Ne ciblez jamais un texte ni une classe CSS : ils changent avec l'interface.
2. **Données** : un parcours ne dépend que de ses propres données. Ajoutez au besoin un article dans `E2eStockSeed.ARTICLES` (backend), ou créez-les par l'écran dans le parcours. N'attendez jamais l'état laissé par un autre parcours.
3. **Attentes** : uniquement des assertions qui attendent l'état de l'écran (`await expect(locator).toHaveText(...)`, `toBeVisible()`, `expect.poll(...)`), jamais `waitForTimeout` ni de pause fixe.
4. **Outils** (`e2e/outils/outils.ts`) : `ecran(page)` (zone de contenu, voir ci-dessous), `seConnecter(page, COMPTES.directrice)` (comptes `directrice`, `stock`, `limite`, `admin`…) (par le formulaire de l'accueil ; étape du code comprise depuis 1k, code lu par `codeRecu`), `jetonApi(request, compte)` (jeton par l'API, étape du code comprise), `seConnecterParSuperAdminLogin(page, compte)` (par `/super-admin-login`, qui charge les droits des modules depuis 1c), `choisirDansSelecteur(...)` (autocomplete site/produit), `attendreStock(page, code, quantite)`, `compteurPieces('BE')`, `capture360(page, 'nn-nom')`. Les bons ont les leurs dans `e2e/parcours/bons.ts`.
5. Capture 360 px de chaque nouvel écran parcouru.
6. `npm run e2e` vert **trois fois de suite** avant de committer un nouveau parcours, chaque résumé atteignant le total annoncé (voir « Vérification d'un passage », §2).

**Zone de contenu.** Cherchez les éléments d'un écran dans `ecran(page)` (le `<main data-testid="contenu">` de la sidebar, seule sortie de routeur de l'espace admin depuis 1c : la seconde, dans `admin.component.html`, rendait chaque écran deux fois). Les boîtes de dialogue (overlay Material), le menu et la déconnexion se cherchent dans `page`.

Les parcours tournent un par un (`workers: 1`), car ils partagent les compteurs de numérotation ; `retries: 0`, pour qu'un parcours instable se voie tout de suite.

## 5. Lire un échec

Tout est dans `e2e-resultats/` (ignoré par git) :

- `rapport/` : rapport HTML (`npm run e2e:rapport`), avec l'étape en échec, la capture et la vidéo ;
- `artefacts/<parcours>/trace.zip` : la trace complète, conservée en cas d'échec. Ouvrez-la avec :

  ```bash
  npx playwright show-trace e2e-resultats/artefacts/<dossier-du-parcours>/trace.zip
  ```

  Pour chaque action, la trace montre l'écran avant et après, le DOM, les requêtes réseau (codes HTTP et corps des réponses du backend) et la console du navigateur ;
- `captures-360/` : captures en 360 px du dernier lancement.

Causes fréquentes :
- « port 8089 déjà pris » : un backend e2e d'un lancement précédent tourne encore. Arrêtez-le (gestionnaire des tâches, processus `java`).
- « MongoDB injoignable » : le replica set de dev ne tourne pas.
- « Timed out waiting … from config.webServer » ou « Process from config.webServer was not able to start » : un serveur n'a pas démarré. Relancez avec `E2E_JOURNAL_SERVEURS=1 npm run e2e` pour voir sa sortie. « insufficient memory for the Java Runtime » : manque de mémoire, voir § 1.
- Une option d'un sélecteur (site, produit) n'apparaît pas : passez par `choisirDansSelecteur`, qui retape la recherche tant que la liste n'est pas chargée.
- Corps d'un envoi multipart (formulaire avec fichier) : `postData()` / `postDataBuffer()` reviennent vides pour la partie JSON envoyée en Blob (Chromium ne la transmet pas). Appelez `capturerPartiesMultipart(page)` avant la navigation, puis lisez la partie par `partieMultipart(page, 'nom')` ; ne jamais vérifier une absence (`not.toContain`) sur un corps qui peut être vide.
- Assistant à étapes (fiche du Personnel) : vérifiez « Étape n sur 5 » après chaque « Suivant » ; une donnée manquante du jeu bloque l'étape sans requête, et le parcours expire sinon 60 s plus loin.
- Clic perdu sur une liste qui se recharge (instabilité du 16/12, `referentiel-article.spec.ts`) : plusieurs listes remplacent leur tableau par un squelette pendant chaque chargement (`@if (loading)`). Un clic donné juste après une saisie de recherche peut tomber pendant ce remplacement : rien ne s'ouvre, et l'action suivante attend jusqu'au délai du test. Attendez la réponse de la recherche avant de cliquer, et passez le bouton à `desactiverAvecMotif(page, motif, bouton)`, qui reclique tant que la fenêtre n'est pas ouverte, relit le motif saisi et attend que la confirmation soit active. Jamais d'attente fixe. **Règle depuis le 30/12** (même défaut sur `referentiel-fournisseur.spec.ts` : clic « Désactiver » donné au moment où arrivait la réponse de la recherche, après le délai de frappe) : toute fenêtre de désactivation commune passe par `desactiverAvecMotif` (désactiver, réformer, retirer, annuler une version de grille) ; toute autre fenêtre ou panneau de motif ouvert par un clic s'ouvre par `ouvrirFenetre(bouton, fenetre)` (annulation d'une pièce, jour férié, panneau des seuils, grille d'évaluation, fichiers à vérifier), puis le parcours vérifie lui-même les messages du motif. Ne jamais cliquer le bouton puis remplir le motif directement.
