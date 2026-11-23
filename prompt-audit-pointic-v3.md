# Audit de l'existant PointIC face au CDC V3 (WTK-CDC-2026-005 V1.4)

Tu es chargé d'un **audit en lecture seule** du code de PointIC (Angular 19 + Spring Boot + MongoDB). L'objectif : savoir précisément ce qui existe déjà, ce qui est partiel et ce qui manque, avant la refonte V3.

## Règles impératives

1. **Ne modifie aucun fichier existant.** Aucune refactorisation, aucune correction, aucun `git commit`. Tu crées seulement les deux fichiers de sortie décrits plus bas.
2. **Chaque affirmation cite sa preuve** : chemin du fichier (et classe ou méthode). Sans preuve trouvée, écris « non trouvé ». Ne devine jamais.
3. **Aucun secret dans les sorties** : pas de mot de passe, URI Mongo complète, clé JWT, token SMS ou e-mail. Indique seulement « présent dans application-*.yml ».
4. Ignore `node_modules`, `target`, `dist`, `.angular`, `build` et les fichiers générés.
5. Si le backend et le frontend sont dans des dossiers ou dépôts séparés, repère-les d'abord et audite les deux. S'il en manque un, dis-le en tête du rapport.
6. Travaille module par module. Tu peux lancer des sous-agents en parallèle (un par module : RH, Exploitation, Stock, Industrie/Production Chimie, socle/sécurité), puis consolider.
7. Si le contexte devient trop long, écris le rapport au fur et à mesure dans le fichier de sortie plutôt que de tout garder en mémoire.

## Phase 1 — Structure du projet

- Arborescence backend et frontend à 3 niveaux (sans les dossiers ignorés), avec une ligne de rôle par dossier principal.
- Versions : Java, Spring Boot, Spring Data MongoDB, Angular, Node, version de MongoDB visée. Liste des dépendances notables (sécurité, PDF, Excel, WebSocket, mail, SMS, planification).
- Modules métier présents. Pour chacun : **legacy ou v2**, le chemin back et front, et le recouvrement entre `exploitation/` et `exploitation-v2`, `stock/` et `stock-v2` (quelles données sont en double, quels écrans sont encore utilisés).
- Fichiers CLAUDE.md et `docs/claude/` : résume en 10 lignes les conventions qui y sont fixées.
- Configuration : profils Spring, variables d'environnement attendues (noms seulement), mode de déploiement (Docker, scripts), hébergement si visible.

## Phase 2 — Inventaire technique

Pour chaque module, donne :
- **Collections MongoDB / documents** : nom, champs principaux, références vers d'autres collections, index déclarés. Signale les données dupliquées entre modules (employé, site, client, article, fournisseur…).
- **API REST** : un tableau par contrôleur (méthode HTTP, chemin, rôle requis, rôle métier en une phrase).
- **Frontend** : routes, composants principaux, services, guards, formulaires clés.
- **Règles métier codées en dur** : seuils, taux, barèmes, constantes (IPRES, CSS, IPM, tolérance de retard, etc.) avec le fichier et la valeur. C'est essentiel : le CDC exige que tout soit paramétré et daté.

Puis les sujets transverses, chacun avec « Présent / Partiel / Absent » et ses preuves :
- Authentification JWT, rôles et permissions (granularité : module, sous-rubrique, action ?), masquage des champs sensibles.
- Journal d'audit, suppressions physiques (`deleteById`, `delete`, routes DELETE) ou annulation tracée.
- Numérotation des pièces (compteurs, risque de trou ou de doublon).
- Utilisation des **transactions MongoDB** (`@Transactional`, `MongoTransactionManager`) et configuration en replica set.
- Paramètres datés (date d'effet) ou valeurs écrasées.
- États calculés ou stockés (principe v2.2 : rien de dupliqué).
- Circuits de validation : génériques ou codés écran par écran.
- Notifications : WebSocket/STOMP, e-mail, SMS, WhatsApp.
- Pointage QR : QR par agence ou par local, GPS, contrôle de rayon, liaison au téléphone, mode hors ligne.
- PWA (service worker, manifest, IndexedDB).
- Import/export Excel, PDF, Word : composants génériques ou spécifiques.
- Pièces jointes et stockage des fichiers (GridFS, disque, S3).
- Tâches planifiées (`@Scheduled`).
- Multi-entreprises (tenantId ou équivalent).
- Tests : nombre de tests back et front, couverture approximative, modules sans test.

## Phase 3 — Confrontation au CDC (checklist)

Pour **chacune** des 111 lignes de la checklist en annexe, attribue un statut :
- **Fait** : la fonction existe et respecte la règle clé.
- **Partiel** : elle existe mais il manque une partie de la règle (dis laquelle).
- **À faire** : rien d'exploitable dans le code.

Pour chaque ligne : statut, preuves (chemins), écart en une ou deux phrases, et une estimation de complexité du reste (S, M, L, XL).

## Phase 4 — Synthèse pour démarrer

- Les 10 écarts les plus importants entre l'existant et les principes du CDC (propriétaire unique de la donnée, pièce numérotée et validée, écriture générée par la pièce, site comme axe analytique, rien ne se supprime, paramètres datés).
- La dette technique qui bloque la V3 (doublons legacy, valeurs en dur, absence de transactions, etc.), classée par gravité.
- Les risques de migration des données existantes (volumes approximatifs par collection si visibles dans des scripts ou des seeds).
- Ce qui est réutilisable tel quel pour le socle (lot 1).
- Les questions que tu n'as pas pu trancher en lisant le code.

## Sorties attendues

1. `docs/audit/etat-des-lieux-v3.md` : phases 1, 2 et 4, en français, avec des titres clairs et des tableaux. Vise 600 à 1 200 lignes.
2. `docs/audit/checklist-v3.csv` : UTF-8, séparateur point-virgule, une ligne par ID de la checklist, avec exactement ces colonnes :
   `ID;Statut;Complexité restante;Preuves;Écart`
   - Statut ∈ {Fait, Partiel, À faire}
   - Complexité restante ∈ {—, S, M, L, XL} (— si Fait)
   - Preuves : chemins séparés par « | »
   - Pas de point-virgule dans les textes.

À la fin, affiche un résumé de 15 lignes maximum : nombre de lignes Fait / Partiel / À faire par lot, et les 5 points les plus urgents.

## Annexe — Checklist CDC V3 (111 fonctions)

```
ID;Réf CDC;Lot;Module;Fonction attendue;Règle clé à vérifier
F001;3;1;Socle;Référentiels partagés : un propriétaire par donnée (client, site, employé, fournisseur, article);Un client, un site, un employé, un article créés une fois sont visibles dans tous les modules selon les droits
F002;3;1;Socle;Numérotation continue des pièces par type et par exercice (DEV, FAC, BS, BE, OF, LOT, DD, BC, BCA, CHQ);Aucun trou ni doublon sur 1 000 validations concurrentes
F003;2 / 14;1;Socle;Annulation tracée au lieu de suppression , écritures et pièces validées non modifiables;Aucune route DELETE sur une pièce de gestion
F004;3;1;Socle;Journal d'audit horodaté et signé (création, modification, validation, annulation);Chaque action sensible est retrouvée dans le journal
F005;3 / 13.1;1;Socle;Moteur de circuits de validation paramétrable (par type de pièce, seuil, Direction en dernier, délégation);Un bon passe le circuit configuré , un refus repart à l'étape précédente avec motif
F006;13.4;1;Socle;Paramètres datés (seuils, listes, barèmes) avec date d'effet;Changer un seuil ne modifie pas les alertes ni paies déjà émises
F007;3;1;Socle;Pièces jointes (photo, PDF) sur toute fiche;GridFS ou stockage objet + métadonnées , composant Angular réutilisable
F008;3;1;Socle;Notifications : in-app, e-mail, SMS/WhatsApp pour alertes critiques;Le code d'activation SMS arrive à 20 agents importés
F009;3 / 12;11;Socle;Barre « Lit / Alimente », bloc « Reçu des autres modules », registre des pièces, matrice des liens;Chaque pièce apparaît dans « Reçu des autres modules » des modules concernés
F010;13.1;1;Paramètres et accès;Utilisateurs : compte créé depuis la fiche du Personnel, désactivé à la sortie, accès externes datés;La sortie validée par la RH désactive le compte le jour même
F011;13.1;1;Paramètres et accès;Profils et droits par sous-rubrique (5 niveaux) + droits sensibles (salaires, prix d'achat, CA sites, export, valider en dernier);Une sous-rubrique à « aucun » disparaît du menu et des tableaux de bord
F012;13.1;1;Paramètres et accès;Journal des accès (connexions, échecs, blocage après 3 codes faux, actions sensibles);Listeners d'authentification , collection non modifiable
F013;13.2;1;Mon espace;Connexion agent : n° de téléphone + code 4 chiffres, activation par SMS;20 agents importés reçoivent leur code et ne voient que Mon espace
F014;13.2;6;Mon espace;Mon espace : informations, congés, bulletins, planning et pointages, demandes (attestation, EPI, avance);Un agent demande un congé et reçoit la réponse dans Mon espace
F015;13.3;1;Socle;« + Nouveau », import par modèle Excel et export dans chaque sous-rubrique;Un import avec erreurs n'injecte que les lignes prêtes , annulation en bloc possible
F016;13.3;1;Socle;Export Excel, Word et PDF de tout écran selon les droits;L'export ne contient que ce que le profil voit
F017;14;1;Socle;Écrans allégés : 3-4 blocs, panneau latéral « + Nouveau », aide repliée, menu groupé par intertitres;Refonte du layout et du menu , composant panneau latéral , liens directs (#finances/4)
F018;14;1;Socle;Sécurité : 2FA Direction et Finances, déconnexion auto, blocage après 3 codes faux;TOTP ou OTP SMS pour profils sensibles , refresh token court , verrouillage
F019;14;1;Socle;Données personnelles (CDP) : durées de conservation, purge/anonymisation tracée, données de santé visibles RH seulement;Job planifié de purge par catégorie (GPS et photos 12 mois…) , masquage « absent » pour les autres profils
F020;14;1;Socle;Sauvegarde quotidienne, copie hors serveur, restauration testée , archive comptable 10 ans;Restauration testée
F021;14;1;Socle;Multi-entreprises (cloisonnement des données);tenantId sur chaque document + filtre global (repository de base) , paramétrage par entreprise
F022;14;1;Socle;Imports courants : pointages sans QR, éléments variables, barèmes, relevé bancaire, balance du cabinet, inventaire;Un pointage importé passe les mêmes contrôles d'anomalie qu'un pointage scanné
F023;14;1;Socle;Reprise des données : plan comptable, tiers, employés, contrats, sites, QR, articles, stock initial, formulations;Scripts de reprise + contrôles , liste des sites à valider (annexe d'avril non fiable)
F024;4.1;11;Direction;Écran principal : 5 indicateurs + 7 « Voir plus », feux, 3 alertes, graphique réel / budget / forecast;La rentabilité d'un site se vérifie pièce par pièce
F025;4.1;11;Direction;Périodes, cumul, comparaisons budget / forecast / N-1 , règle du forecast et informations nouvelles validées;Moteur de périodes partagé , collection informations_nouvelles , forecast figé chaque fin de mois (versions)
F026;4.2;11;Direction;Tableau de bord par axe : ~25 indicateurs (croissance, rentabilité, cash, humain, client, risque);Catalogue d'indicateurs paramétrable (fiche indicateur : calcul, cible, seuils, responsable, fréquence)
F027;4.3;11;Direction;12 rapports de décision (rentabilité site / activité, balance âgée, plan de trésorerie, budget…);Un service par rapport, réutilisant l'analytique des Finances , export PDF/Excel
F028;4.4;11;Direction;Simulation (salaires, SMIG, client perdu, révision de prix, agent ajouté) et saisonnalité;Moteur de simulation sur le compte de résultat prévisionnel , réutilise 11.15
F029;4.5;11;Direction;Alertes guidées (3 niveaux, responsable + action) et revue mensuelle PDF le 5 du mois;La revue mensuelle est générée sans aucune saisie
F030;4.5;11;Direction;Centre de validation : bons de caisse, dépenses, devis, chèques, congés, paies en attente;Vue agrégée sur le moteur de circuits
F031;4.6;11;Direction;Tableau de bord de réunion (catalogue, cases à cocher, modèles, « Mon modèle », export HTML/PDF/Excel), aussi dans chaque rubrique;Catalogue d'indicateurs commun + composant de composition , export HTML autonome
F032;5.1;6;RH;Accueil RH et présences du jour en direct (statuts, filtres, alertes partagées avec l'Exploitation);Flux temps réel via WebSocket , statuts calculés (pas stockés) , filtres département/site
F033;5.1;6;RH;Qualification des absences sous 48 h, récidive, régularisations, clôture mensuelle des présences (Exploitation puis RH);La feuille de présence sort sans retraitement
F034;5.2;6;RH;Profil unique de l'agent (identité, contrat, présences, congés, paie, dotations, compétences, suivi, documents) , mouvements , organigramme;Vue agrégée lisant les autres modules , historisation datée des mouvements
F035;5.3;6;RH;Congés et absences : types paramétrés, demande mobile, validation, contrôle effectif du site, soldes, planning des congés, heures sup;Types d'absence en paramètres , acquisition 2 j/mois automatique , contrôle effectif contrat
F036;5.4;6;RH;Paie : rubriques paramétrables, calcul brut → net (IPRES, CSS, IPM, IR, TRIMF, CFCE), barèmes datés;Paie d'un mois = méthode actuelle sur 5 bulletins de référence du cabinet
F037;5.4;6;RH;Préparation et validation agent par agent : variables reçues, bulletin provisoire, rubriques ajoutées, blocages, génération, paie hors cycle;Génération impossible tant qu'un bulletin est « à vérifier »
F038;5.4;6;RH;Contrôles de paie : variations > 10 %, avances et prêts (plafond 30 %), journaliers, prime d'assiduité;Contrôles calculés à l'ouverture du mois , blocage au-delà du plafond
F039;5.4;6;RH;Bulletins PDF, envoi e-mail/WhatsApp, états de paiement (virement, Wave, Orange Money, espèces);Génération PDF serveur pour volume , états par mode de paiement
F040;5.4;6;RH;Déclarations IPRES, CSS, IR/TRIMF, CFCE, DAS , calendrier , rapprochement cumuls / déclaré;États au format organisme , échéances paramétrées « à confirmer » , preuve de dépôt
F041;5.4;6;RH;Coût de revient d'un poste (transport, provision CP, fin de contrat, EPI, encadrement, IPM, CSS plafonnée);Coût mi-temps ≈ 62 % d'un temps plein
F042;5.4;6;RH;Paie par mois : vues globale / client / agence / agent, comparaison entre années, drill-down;Agrégation des paies clôturées , composant tableau mois en colonnes réutilisable (aussi en 8.13)
F043;5.5;6;RH;Développement RH : recrutement, intégration, habilitations (alertes 60/30/7 j), formation, entretiens, polyvalence, mobilité;Habilitation expirée → blocage d'affectation , polyvalence lue par le planning
F044;5.6;6;RH;Documents et modèles : contrat, attestations, certificat, solde de tout compte, sanctions;Moteur de modèles avec champs [ ] (docx/PDF) , document édité non modifiable
F045;5.7;6;RH;Paramétrage par entreprise : organisation, contrats, temps, absences, paie, IPM (3 modalités), ancienneté, échéances, majorations HS;Écran administrateur , aucune valeur Cleanic dans le code
F046;5.8 / 5.9;6;RH;Indicateurs détaillés (turnover, genre, coût par site…) et extractions journalisées;Exports filtrés selon droits et journalisés
F047;5.10;6;RH;Circuit disciplinaire en 4 étapes, liste de sortie, obligations employeur (délégués, AT, visite médicale, registre, journaliers);Workflow imposé , rappels d'échéance
F048;5.11;6;RH;Grille de rémunération (9 niveaux × 3 échelons), contrôles SMIG, part variable, positionnement et scénarios de masse salariale;Un taux horaire sous le SMIG bloque le bulletin
F049;5.12;6;RH;Personnes payées hors salaire (stagiaires, prestataires, journaliers) et alertes de requalification;Statuts de paiement , répartition des factures prestataires au prorata des pointages
F050;5.13;6;RH;Fin de contrat : préavis, indemnités, congés non pris, solde de tout compte calculé;Règles paramétrées à faire valider par le conseil juridique
F051;6.1;2;Exploitation;Fiche site : lien contrat, cahier des charges par zone, dotation, priorité A/B/C, GPS et rayon, pénalités, contrats en heures;Site créé par le Commercial, complété par l'Exploitation , compteur heures vendues/pointées
F052;6.1;2;Exploitation;Deux QR par local (pointage / appréciation), régénération;Ajouter le QR d'appréciation , régénérer annule l'ancien
F053;6.2;2;Exploitation;Planning : affectations multiples par jour, agents fixes / tournée / volants / équipes, modèle hebdomadaire, temps de trajet;Sur 3 sites pilotes pendant 2 semaines
F054;6.2;2;Exploitation;Plafond ferme de l'effectif du contrat + 4 exceptions (renfort, accompagnement, remplacement, avenant);Règle de blocage à la saisie , statut « en accompagnement » porté par l'affectation
F055;6.2;2;Exploitation;Coût suivant les heures pointées (répartition multi-locaux), jours fériés et fêtes mobiles, diffusion WhatsApp, trace des modifications;Calcul de répartition au prorata , calendrier annuel , envoi WhatsApp le jeudi
F056;6.3;2;Exploitation;Pointage QR + GPS : rayon 200 m, multi-passages, heure serveur, téléphone unique, photo aléatoire;Les alertes arrivent au bon superviseur
F057;6.3;2;Exploitation;Pointage hors ligne différé, agent sans smartphone (chef d'équipe), sans GPS (photo obligatoire), passage superviseur;Fonctionne sur Android d'entrée de gamme en réseau faible
F058;6.4;2;Exploitation;Alertes : retard, absence, site non couvert , escalade selon la priorité , récap 18 h , délai de prise en charge;Scheduler + escalade , indicateur du délai de prise en charge
F059;6.5;2;Exploitation;Interventions : fiche de passage, bon d'intervention, prérequis bloquants (habilitation, stock, matériel), rapport, avis client automatique;Contrôles inter-modules avant lancement , e-mails avec liens Confirmer/Reporter , replanification auto
F060;6.6;2;Exploitation;Contrôle qualité terrain : grille notée 1-4, score sur 100, NC sous 70, appréciations des usagers par QR;Un contrôle sous le seuil ouvre une NC suivie jusqu'à clôture
F061;6.7 / 6.10;2;Exploitation;Matériel et véhicules : parc, affectation, entretien, arbitrage réparer/remplacer, alertes assurance et visite technique;Collection parc commune matériel/véhicules
F062;6.8;2;Exploitation;Entretiens phytosanitaires (3D) : calendrier, rappels;
F063;6.9;2;Exploitation;Tableau de bord 7 h : 5 indicateurs, « À traiter » outillé (remplaçants avec distance et surcoût), « Ce qui arrive »;Calculs temps réel , proposition de remplaçants triés
F064;7.1;8;Industrie;Magasin de production : 4 familles d'articles, entrées avec lot fournisseur, sorties motivées, couverture, péremption FIFO;Vue du stock unique (pas de second stock)
F065;7.2;8;Industrie;Formulations scellées et versionnées, coût théorique, confidentialité;Verrou à la validation , nouvelle version = nouveau document , droits restreints + traçage des consultations
F066;7.3;8;Industrie;Production en 3 temps (préparer, fabriquer, déclarer), écart > 5 %, rendement, contrôle qualité, statuts, échantillon témoin;À partir d'un bidon vendu : lot, matières, contrôles et coût de revient
F067;7.3;8;Industrie;Programme de production hebdomadaire proposé (minimum, couverture < 10 j, commandes);Job hebdomadaire , lignes validables
F068;7.4;8;Industrie;Conditionnement par format, sortie auto des emballages, étiquette avec QR du lot, valorisation au coût réel;Nomenclature d'emballage par format , génération d'étiquettes
F069;7.4;8;Industrie;Registre et traçabilité des lots (montante/descendante), statuts, retours produit et rappel ciblé;Format de lot JAV-AAMMJJ-01 , graphe de traçabilité , blocage quarantaine
F070;7.5;8;Industrie;R&D : essais, fil des essais, passage en recette, coût imputé;
F071;7.6;8;Industrie;Tableau de bord Industrie et suivi des productions (taux d'écoulement, périodicité);
F072;8.1;3;Stock;Catalogue unique d'articles (6 familles, nature consommable/durable), magasins, transferts;Un article créé au Stock apparaît dans les devis
F073;8.1;3;Stock;Consultation 3 offres, bon de commande, réception rapprochée, dossier d'importation (coût rendu Dakar);Répartition des frais d'approche , statuts de commande
F074;8.2 / 8.6;3;Stock;Bons d'entrée et de sortie multi-lignes, destinataire obligatoire, disponible / réservé / restant, alertes par ligne, stock négatif interdit;Calcul du disponible net des réservations , transaction sur le bon entier
F075;8.3;3;Stock;Analyse des consommations (site, chantier, dons, dérives > 20 %, ratios);
F076;8.4;3;Stock;Valorisation au CUMP, valeur à date passée, stock dormant, lien comptable classe 3;Valeur du stock = soldes de classe 3
F077;8.7;3;Stock;Besoins et livraisons mensuelles des sites (relevé avant le 25, validation, préparation avec réservation, livraison signée QR);Workflow mensuel , réservation libérée à l'annulation , stock physique baissé à la signature
F078;8.8 / 8.9;3;Stock;Charges par site et contrôles croisés entre modules;Écriture analytique par bon validé , écran de contrôles
F079;8.10;3;Stock;Circuits par type de bon (Direction toujours / au-dessus du seuil / jamais) et visibilité par profil;Via le moteur de circuits , masquage des prix selon le profil
F080;8.11 / 8.12;3;Stock;Réapprovisionnement proposé et inventaires (figé à T, comptage à l'aveugle, écarts, motifs, validation);Stock théorique = inventaire physique à l'écart toléré près
F081;8.13;3;Stock;Distribution aux sites mois par mois, comparaison entre années;Réutiliser le composant tableau mensuel (5.4 Paie par mois)
F082;9.1;5;Commercial;Prospects et clients : fiche, étapes en colonnes, visite technique, activités, passage en client;Kanban Angular (CDK drag-drop)
F083;9.2;5;Commercial;Devis en 7 étapes (coût complet du poste, consommables, durables, matériel, transport, frais, marge par bloc), prix plancher bloquant;Un prix sous le coût de revient bloque le devis
F084;9.3;5;Commercial;Appels d'offres, pièces administratives, cautions et garanties;
F085;9.4;5;Commercial;Contrats, ouverture des sites, échéances, avenants, fiche client, rentabilité par contrat;Événement « contrat signé » → sites, planning, dotation
F086;9.4 bis;5;Commercial;Révision des prix, indexation SMIG, grille standard, visites de courtoisie, commissions;Simulateur par paliers , avenants auto
F087;9.5;5;Commercial;Facturation récurrente et ponctuelle, avoirs, pièces exigées, dépôt tracé, travaux supplémentaires, facturé contre réalisé, composition en 3 blocs;Factures mensuelles en une validation , balance âgée = solde 411
F088;9.6;5;Commercial;Recouvrement : échéancier, balance âgée, relances 3 niveaux, promesses;
F089;9.7;5;Commercial;Vente de produits : catalogue, commandes (dont WhatsApp), livraison par lot, vente au comptant;
F090;9.8;5;Commercial;Satisfaction et indicateurs commerciaux (5 familles);
F091;10.1;9;QHSE;Processus, documents qualité, registre unique des NC (5 pourquoi), plan d'actions, audits, revue de direction;Un contrôle sous le seuil ouvre une NC suivie jusqu'à clôture
F092;10.2;9;QHSE;HSE : accidents (jours d'arrêt → RH), EPI par poste, FDS consultables par scan, plans de prévention, déchets;
F093;10.4 / 10.5;9;QHSE;Banque de procédures (cycle de vie, accès terrain, audio wolof, lu et compris) et demandes à la QHSE;Stockage médias , accusés de lecture par version
F094;10.6 / 10.7;9;QHSE;Feuille de route ISO 9001, risques, veille réglementaire, environnement;
F095;10.8;9;QHSE;Remontées terrain (nettoyage et phytosanitaire), récurrence, suivi des postes d'appâtage;
F096;10.3;9;QHSE;Tableau de bord QHSE;
F097;11.1;4;Finances;Caisse et bons de caisse : types, circuit, paiement signé, justification sous 72 h, arrêté quotidien;L'arrêté de caisse tombe juste chaque jour pendant 2 semaines
F098;11.2;4;Finances;Chèques émis et reçus, chéquiers, remises, rejets;
F099;11.3 / 11.4;4;Finances;Banques et mobile money, transferts internes, encaissements lettrés, import de relevé, rapprochement;Rapprochement d'un mois sur une banque = écart zéro
F100;11.5;4;Finances;Fournisseurs, factures rapprochées (commande, réception, facture), charges récurrentes, échéancier;
F101;11.17;4;Finances;Demandes de dépense : classement par nature, imputation analytique (5 cas, clés de répartition), 3 offres, paiement, justificatif;Une dépense demandée sur téléphone est validée, payée et justifiée sous 72 h
F102;11.10;4;Finances;Trésorerie : position, plan à 6 mois, alertes;
F103;11.6;7;Finances;Comptabilité de gestion : plan SYSCOHADA, tiers, journaux, écritures auto à contrôler, OD, lettrage, clôture;Écriture de paie équilibrée
F104;12.3;7;Finances;Modèles d'écritures automatiques (ventes, TVA à l'encaissement, précompte, paie, stock, caisse…);Tables de modèles paramétrables par événement
F105;11.7 / 11.18;7;Finances;TVA (exigibilité à l'encaissement), fiscalité, calendrier fiscal, attestations, assurances, sous-traitance;
F106;11.8 / 11.9;7;Finances;Immobilisations, emprunts, états (grand livre, balance, CR SYSCOHADA, bilan, flux);États de gestion uniquement
F107;11.11 / 11.16;7;Finances;Contrôles de cohérence (~30) et clôture mensuelle J+1 à J+5, reporting mensuel;Liste de contrôles bloquants
F108;11.13;7;Finances;Export Sage 100 et rapprochement avec la balance du cabinet;Un mois importé dans Sage donne la même balance, le même résultat et la même TVA
F109;11.12;7;Finances;Tableau de bord Finances;
F110;11.14;10;Contrôle de gestion;Analytique par site, client et activité , centres de coût , répartition des frais de support;Charges analytiques = charges générales
F111;11.15;10;Contrôle de gestion;Budget : cycle, hypothèses et simulation, 3 scénarios, par centre, suivi des écarts, atterrissage;Réalisé de chaque centre comparé à son budget
```