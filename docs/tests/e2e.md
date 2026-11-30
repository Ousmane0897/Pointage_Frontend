# Essais de bout en bout (Playwright)

Sous-branche `refonte/v3-outillage` (26/11/2026). Les essais pilotent un vrai navigateur (Chromium) sur l'application complète : backend Spring et front Angular, qui tournent sur le poste, avec une base MongoDB dédiée. Ils remplacent les essais manuels des sous-branches. Compte rendu de la mise en place : `docs/refonte/outillage.md` du dépôt backend.

> **Règle de la refonte.** Toute sous-branche qui modifie un écran ajoute ou met à jour ses parcours e2e ; `npm run e2e` est vert avant de déclarer une sous-branche terminée.

## 1. Prérequis (une fois par poste)

| Quoi | Pourquoi |
|---|---|
| MongoDB local en **replica set** `rs0` sur `localhost:27017` (service Windows MongoDB, ou `docker compose -f docker-compose.dev.yml up -d` dans le backend) | transactions du backend (lot 1 / 1a) |
| JDK 21 (`java` dans le PATH) ; dépôt backend à côté du front (`../Pointage-Cleanic-Backend`, sinon `E2E_BACKEND_DIR`) | le lanceur construit le jar du backend (`gradlew bootJar`) puis le démarre |
| `npm ci` puis `npx playwright install chromium` | navigateur des essais |
| `e2e/.env.e2e` (copie de `e2e/.env.e2e.example`, **non suivie par git**) | mots de passe des deux comptes d'essai |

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

Le profil `e2e` crée le jeu de départ par Mongock (ChangeUnits `9101` et `9102`, `@Profile("e2e")`, sur le modèle du profil `demo`) :

| Donnée | Valeur |
|---|---|
| Super-admin | `superadmin@e2e.pointic.test` / `E2E_SUPERADMIN_PASSWORD` |
| Compte limité au Stock | `stock@e2e.pointic.test` / `E2E_STOCK_PASSWORD` (rôle `CONTROLEUR_STOCK`, tous les drapeaux `stock.*`, rien d'autre) |
| Site | « Site d'essai E2E » (`E2E-SITE`) |
| Articles (un par parcours) et stock initial | `E2E-ENTREE` 0, `E2E-SORTIE` 50, `E2E-ABANDON` 0, `E2E-ANNULATION` 30, `E2E-INVENTAIRE` 20 |

Le front d'essai est servi sur `127.0.0.1:4300`, déjà autorisé par le CORS du backend (motif `http://127.0.0.1:*`) : aucune origine n'a été ajoutée.

Le dev (backend 8080, front 4200, base `cleanic`) peut tourner en même temps, si la mémoire le permet.

## 3. Parcours couverts (`e2e/parcours/`)

| Fichier | Vérifie |
|---|---|
| `connexion.spec.ts` | connexion super-admin, puis tableau de bord ; déconnexion, jeton effacé, espace admin refusé |
| `bon-entree.spec.ts` | création (`BROUILLON-…`), soumission, validation, puis numéro `BE-<année>-0001` ; stock 0 → 25 |
| `bon-sortie-annulation.spec.ts` | création, validation (`BS-<année>-…`), stock 50 → 40 ; annulation motivée, puis bandeau « annulé » avec le motif, stock rétabli à 50 |
| `abandon-brouillon.spec.ts` | brouillon abandonné, puis bandeau « abandonné », toujours `BROUILLON-…`, compteur `compteurs_pieces` inchangé |
| `motif-trop-court.spec.ts` | motif de 4 puis 9 caractères : message d'erreur, bouton désactivé, pièce restée effective |
| `inventaire.spec.ts` | planification (sélection d'un article), comptage 17 pour 20 avec justification, validation, clôture (`INV-<année>-…`) ; stock 20 → 17 |
| `droits.spec.ts` | le compte Stock arrive sur la page par défaut, ne voit que le menu Stock (et « Congés », l'espace personnel de tout compte) ; `/admin/rh/…` tapée à la main renvoie à la page par défaut |
| `ecran-unique.spec.ts` | la liste des produits n'appelle `GET /api/stock/produits` qu'une fois à son ouverture (une seule sortie de routeur, 1c) |
| `connexion-super-admin.spec.ts` | le compte Stock connecté par `/super-admin-login` voit le menu Stock et pas les autres ; les droits chargés ouvrent les routes Stock (1c) |
| `seuils-stock.spec.ts` | les écrans Stock lisent leurs seuils dans les paramètres du serveur : dormance 6 mois, horizon d'approvisionnement 3, écart d'inventaire 5, surconsommation 30 ; la liste des plafonds se charge (1c) |
| `seuils-et-listes.spec.ts` | « Seuils et listes » (super-admin) : programmer une valeur future puis l'annuler avec un motif ; date d'effet passée refusée ; ajout d'un élément à une liste de choix ; un compte Stock n'a ni le menu ni l'écran (1c) |
| `parametres-dates.spec.ts` | écrans de module datés : barème des congés, escalade Terrain et méthode globale de valorisation programment une version au lendemain, annoncée à l'écran, la valeur du jour restant inchangée ; jour férié créé puis annulé (motif trop court refusé), affiché barré sans action (1c) |

Chaque écran parcouru est aussi capturé en **360 px de large** (Android d'entrée de gamme, CDC §14) dans `e2e-resultats/captures-360/`.

## 4. Ajouter un parcours

1. **Sélecteurs** : ajoutez un attribut `data-testid` à l'élément visé dans le template (`data-testid="bon-valider"`, ou `[attr.data-testid]="'produit-' + p.code"` dans une boucle). Ne ciblez jamais un texte ni une classe CSS : ils changent avec l'interface.
2. **Données** : un parcours ne dépend que de ses propres données. Ajoutez au besoin un article dans `E2eStockSeed.ARTICLES` (backend), ou créez-les par l'écran dans le parcours. N'attendez jamais l'état laissé par un autre parcours.
3. **Attentes** : uniquement des assertions qui attendent l'état de l'écran (`await expect(locator).toHaveText(...)`, `toBeVisible()`, `expect.poll(...)`), jamais `waitForTimeout` ni de pause fixe.
4. **Outils** (`e2e/outils/outils.ts`) : `ecran(page)` (zone de contenu, voir ci-dessous), `seConnecter(page, COMPTES.superadmin)` (par le formulaire de l'accueil), `seConnecterParSuperAdminLogin(page, compte)` (par `/super-admin-login`, qui charge les droits des modules depuis 1c), `choisirDansSelecteur(...)` (autocomplete site/produit), `attendreStock(page, code, quantite)`, `compteurPieces('BE')`, `capture360(page, 'nn-nom')`. Les bons ont les leurs dans `e2e/parcours/bons.ts`.
5. Capture 360 px de chaque nouvel écran parcouru.
6. `npm run e2e` vert **trois fois de suite** avant de committer un nouveau parcours.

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
