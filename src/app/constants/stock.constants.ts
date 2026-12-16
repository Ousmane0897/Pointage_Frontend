/**
 * Constantes du module Stock v2 / 7.3 Stocks & Approvisionnement.
 *
 * Toutes les valeurs partagées par plusieurs composants (libellés de statut,
 * couleurs de badges, unités, seuils par défaut, palette charts) sont
 * regroupées ici. AUCUNE valeur ne doit être codée en dur dans les composants.
 */

import { UniteStock } from '../models/stock-v2-produit.model';
import { TypeMouvement, MotifMouvement } from '../models/stock-v2-mouvement.model';
import { FluxSynthese } from '../models/stock-v2-synthese.model';
import { StatutStock } from '../models/stock-v2-etat-stock.model';
import { StatutInventaire } from '../models/stock-v2-inventaire.model';
import { StatutBon, ActionWorkflow } from '../models/stock-v2-workflow.model';
import { TypeEntree } from '../models/stock-v2-bon-entree.model';
import { TypeSortie, TypeDestinataire, NatureDon } from '../models/stock-v2-bon-sortie.model';
import { GranularitePlafond } from '../models/stock-v2-plafond.model';
import { SensEcartDotation } from '../models/stock-v2-dotation.model';
import { StatutChantier } from '../models/stock-v2-chantier.model';

// ─── Familles d'article (lot 1 / 1e) ────────────────────────────────────────
// La famille remplace l'ancien « type de produit ». La source est la liste de choix
// `stock.famillesArticles` (FamillesArticlesService) ; les 6 familles du CDC §8.1
// ci-dessous servent de repli (libellés quand seul le code est renvoyé) et de couleurs.

export const LISTE_FAMILLES_ARTICLES = 'stock.famillesArticles';

export const LIBELLES_FAMILLE: Record<string, string> = {
  MATIERES_PREMIERES: 'Matières premières',
  EMBALLAGES: 'Emballages',
  PRODUITS_FINIS: 'Produits finis',
  CONSOMMABLES: 'Consommables',
  EPI_TENUES: 'EPI et tenues',
  MATERIEL: 'Matériel',
};

export const ORDRE_FAMILLES: string[] = [
  'MATIERES_PREMIERES', 'EMBALLAGES', 'PRODUITS_FINIS', 'CONSOMMABLES', 'EPI_TENUES', 'MATERIEL',
];

const COULEURS_FAMILLE: Record<string, { bg: string; text: string }> = {
  MATIERES_PREMIERES: { bg: 'bg-blue-100',   text: 'text-blue-700' },
  EMBALLAGES:         { bg: 'bg-cyan-100',   text: 'text-cyan-700' },
  PRODUITS_FINIS:     { bg: 'bg-indigo-100', text: 'text-indigo-700' },
  CONSOMMABLES:       { bg: 'bg-teal-100',   text: 'text-teal-700' },
  EPI_TENUES:         { bg: 'bg-amber-100',  text: 'text-amber-700' },
  MATERIEL:           { bg: 'bg-slate-200',  text: 'text-slate-700' },
};

/** Libellé d'une famille par son code (repli : le code lui-même, ou « — »). */
export function libelleFamille(code: string | null | undefined): string {
  if (!code) return '—';
  return LIBELLES_FAMILLE[code] ?? code;
}

/** Couleurs du badge d'une famille (gris pour une famille ajoutée à la liste). */
export function couleurFamille(code: string | null | undefined): { bg: string; text: string } {
  return (code && COULEURS_FAMILLE[code]) || { bg: 'bg-gray-100', text: 'text-gray-700' };
}

export type NatureArticle = 'CONSOMMABLE' | 'DURABLE';

export const LIBELLES_NATURE: Record<NatureArticle, string> = {
  CONSOMMABLE: 'Consommable',
  DURABLE: 'Durable',
};

// ─── Unités de mesure ───────────────────────────────────────────────────────

export const LIBELLES_UNITE: Record<UniteStock, string> = {
  KG: 'kg',
  G: 'g',
  L: 'L',
  ML: 'mL',
  PIECE: 'pce',
  M2: 'm²',
  M3: 'm³',
  METRE: 'm',
  CARTON: 'carton',
  LOT: 'lot',
};

export const ORDRE_UNITES: UniteStock[] = [
  'KG', 'G', 'L', 'ML', 'PIECE', 'M2', 'M3', 'METRE', 'CARTON', 'LOT',
];

// ─── Types de mouvement ─────────────────────────────────────────────────────

export const LIBELLES_TYPE_MOUVEMENT: Record<TypeMouvement, string> = {
  ENTREE: 'Entrée',
  SORTIE: 'Sortie',
};

export const COULEURS_TYPE_MOUVEMENT: Record<TypeMouvement, { bg: string; text: string }> = {
  ENTREE:    { bg: 'bg-green-100',  text: 'text-green-700' },
  SORTIE:    { bg: 'bg-red-100',    text: 'text-red-700' },
};

/**
 * Filtre de flux de la Synthèse mensuelle — purement cosmétique (masque les
 * colonnes / séries du flux non retenu), aucun paramètre serveur associé.
 */
export const LIBELLES_FLUX_SYNTHESE: Record<FluxSynthese, string> = {
  TOUT: 'Tout',
  ENTREE: 'Flux entrée',
  SORTIE: 'Flux sortie',
};

export const ORDRE_FLUX_SYNTHESE: FluxSynthese[] = ['TOUT', 'ENTREE', 'SORTIE'];

// ─── Libellés de mois (yyyy-MM) ─────────────────────────────────────────────

export const LIBELLES_MOIS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

export const LIBELLES_MOIS_COURTS = [
  'Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin',
  'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.',
];

/** `'2026-01'` → `'Janvier 2026'`. Renvoie l'entrée telle quelle si le format est inattendu. */
export function formaterMois(mois: string): string {
  return formaterAvec(mois, LIBELLES_MOIS);
}

/** `'2026-01'` → `'Janv. 2026'` — en-têtes de tableau, puces et légende de graphique. */
export function formaterMoisCourt(mois: string): string {
  return formaterAvec(mois, LIBELLES_MOIS_COURTS);
}

/** `'2026-02'` → `'2026-02-01'`. Chaîne vide si le format est inattendu. */
export function premierJourDuMois(mois: string): string {
  const [annee, numero] = decomposerMois(mois);
  return annee ? `${annee}-${String(numero).padStart(2, '0')}-01` : '';
}

/**
 * `'2026-02'` → `'2026-02-28'` (`'2024-02'` → `'2024-02-29'`). Chaîne vide si le
 * format est inattendu.
 *
 * ⚠ La date est construite en **local** et seul le numéro de jour en est lu :
 * passer par `toISOString()` décalerait d'un jour selon le fuseau.
 */
export function dernierJourDuMois(mois: string): string {
  const [annee, numero] = decomposerMois(mois);
  if (!annee) return '';
  const dernierJour = new Date(Number(annee), numero, 0).getDate();
  return `${annee}-${String(numero).padStart(2, '0')}-${String(dernierJour).padStart(2, '0')}`;
}

/** `'2026-02'` → `['2026', 2]` ; `['', 0]` si le format est inattendu. */
function decomposerMois(mois: string): [string, number] {
  const [annee, brut] = (mois ?? '').split('-');
  const numero = Number(brut);
  if (!annee || Number.isNaN(numero) || numero < 1 || numero > 12) return ['', 0];
  return [annee, numero];
}

function formaterAvec(mois: string, libelles: string[]): string {
  const [annee, numero] = (mois ?? '').split('-');
  const index = Number(numero) - 1;
  if (!annee || index < 0 || index > 11 || Number.isNaN(index)) return mois;
  return `${libelles[index]} ${annee}`;
}

// ─── Motifs de mouvement ────────────────────────────────────────────────────

export const LIBELLES_MOTIF_MOUVEMENT: Record<MotifMouvement, string> = {
  ACHAT: 'Achat',
  PRODUCTION: 'Production',
  CONSOMMATION: 'Consommation',
  VENTE: 'Vente',
  AJUSTEMENT: 'Ajustement',
  RETOUR: 'Retour',
  PERTE: 'Perte / casse',
};

/** Motifs proposés selon le type de mouvement sélectionné. */
export const MOTIFS_PAR_TYPE: Record<TypeMouvement, MotifMouvement[]> = {
  ENTREE: ['ACHAT', 'PRODUCTION', 'RETOUR', 'AJUSTEMENT'],
  SORTIE: ['CONSOMMATION', 'VENTE', 'PERTE', 'AJUSTEMENT'],
};

// ─── Statuts d'état de stock ────────────────────────────────────────────────

export const LIBELLES_STATUT_STOCK: Record<StatutStock, string> = {
  RUPTURE: 'Rupture',
  CRITIQUE: 'Seuil critique',
  OK: 'Disponible',
};

export const COULEURS_STATUT_STOCK: Record<StatutStock, { bg: string; text: string; dot: string }> = {
  RUPTURE:  { bg: 'bg-red-100',    text: 'text-red-700',    dot: 'bg-red-500' },
  CRITIQUE: { bg: 'bg-amber-100',  text: 'text-amber-700',  dot: 'bg-amber-500' },
  OK:       { bg: 'bg-green-100',  text: 'text-green-700',  dot: 'bg-green-500' },
};

// ─── Statuts d'inventaire (workflow) ────────────────────────────────────────

export const LIBELLES_STATUT_INVENTAIRE: Record<StatutInventaire, string> = {
  BROUILLON: 'Brouillon',
  COMPTAGE: 'Comptage',
  VALIDATION: 'Validation',
  CLOTURE: 'Clôturé',
  ANNULE: 'Annulé',
  ABANDONNE: 'Abandonné',
};

export const COULEURS_STATUT_INVENTAIRE: Record<StatutInventaire, { bg: string; text: string }> = {
  BROUILLON:  { bg: 'bg-slate-100',  text: 'text-slate-700' },
  COMPTAGE:   { bg: 'bg-blue-100',   text: 'text-blue-700' },
  VALIDATION: { bg: 'bg-amber-100',  text: 'text-amber-700' },
  CLOTURE:    { bg: 'bg-green-100',  text: 'text-green-700' },
  ANNULE:     { bg: 'bg-rose-100',   text: 'text-rose-800' },
  ABANDONNE:  { bg: 'bg-zinc-100',   text: 'text-zinc-500' },
};

/** Étapes du workflow d'inventaire (stepper de la saisie). */
export const ORDRE_STATUTS_INVENTAIRE: StatutInventaire[] = [
  'BROUILLON', 'COMPTAGE', 'VALIDATION', 'CLOTURE',
];

/** Statuts proposés dans le filtre de la liste : étapes + statuts clos (refonte V3, 1b). */
export const STATUTS_FILTRE_INVENTAIRE: StatutInventaire[] = [
  ...ORDRE_STATUTS_INVENTAIRE, 'ANNULE', 'ABANDONNE',
];

// ─── Palette graphiques (alignée sur RH / Production Chimie) ─────────────────

export const COULEURS_CHARTS: readonly string[] = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F97316', '#6366F1', '#84CC16',
];

// ─── Paramètres généraux ────────────────────────────────────────────────────
//
// Valeurs d'affichage seulement. Les seuils métier (dormance, horizon d'approvisionnement, écart
// d'inventaire, jauges de plafonds, surconsommation, valorisation) sont des paramètres datés lus
// sur le serveur (`ParametresService`, lot 1 / 1c) : n'en ajoutez aucun ici, le script
// `npm run verif:seuils` (CI) refuse tout nombre hors de sa liste blanche d'affichage.

export const PARAMETRES_STOCK = {
  /** Pagination par défaut (lignes par page). */
  pageSize: 20,
  /** Taille max d'une photo produit (Mo). */
  tailleMaxPhotoMo: 5,
  /** Taille max de la fiche technique (Mo). */
  tailleMaxFicheMo: 10,
  /** Types d'images acceptés pour la photo produit. */
  typesImageAcceptes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  /** Types acceptés pour la fiche technique. */
  typesFicheAcceptes: ['application/pdf'] as const,
  /** Nombre d'éléments du top consommations. */
  topConsommations: 10,
};

/** Devise et formatage des montants (FCFA, sans décimales). */
export const DEVISE = 'FCFA';

// ════════════════════════════════════════════════════════════════════════════
// 7.4 Contrôle des mouvements (entrées & sorties)
// ════════════════════════════════════════════════════════════════════════════

// ─── Catégorisation des entrées (enums figés) ───────────────────────────────

export const LIBELLES_TYPE_ENTREE: Record<TypeEntree, string> = {
  ACHAT_FOURNISSEUR: 'Achat fournisseur',
  RETOUR_PRODUCTION: 'Retour de production',
  REINTEGRATION: 'Réintégration',
};

export const DESCRIPTIONS_TYPE_ENTREE: Record<TypeEntree, string> = {
  ACHAT_FOURNISSEUR: 'Réception de marchandises commandées auprès d’un fournisseur externe.',
  RETOUR_PRODUCTION: 'Retour en stock de produits issus de la production interne.',
  REINTEGRATION: 'Réintégration en stock (retour terrain, annulation de sortie, surplus).',
};

export const COULEURS_TYPE_ENTREE: Record<TypeEntree, { bg: string; text: string }> = {
  ACHAT_FOURNISSEUR:     { bg: 'bg-emerald-100', text: 'text-emerald-700' },
  RETOUR_PRODUCTION:     { bg: 'bg-teal-100',    text: 'text-teal-700' },
  REINTEGRATION:         { bg: 'bg-indigo-100',  text: 'text-indigo-700' },
};

export const ORDRE_TYPES_ENTREE: TypeEntree[] = [
  'ACHAT_FOURNISSEUR', 'RETOUR_PRODUCTION', 'REINTEGRATION',
];

// ─── Catégorisation des sorties (enums figés) ───────────────────────────────

export const LIBELLES_TYPE_SORTIE: Record<TypeSortie, string> = {
  DISTRIBUTION_AGENCE_SITE_CLIENT: 'Distribution agence / site client',
  DISTRIBUTION_CHANTIER: 'Distribution chantier',
  VENTE_PRODUIT: 'Vente de produit',
  CONSOMMATION_INTERNE: 'Consommation interne',
  DON: 'Don',
};

export const DESCRIPTIONS_TYPE_SORTIE: Record<TypeSortie, string> = {
  DISTRIBUTION_AGENCE_SITE_CLIENT: 'Dotation envoyée vers une agence ou un site client.',
  DISTRIBUTION_CHANTIER: 'Approvisionnement d’un chantier ou d’une intervention terrain.',
  VENTE_PRODUIT: 'Sortie liée à une vente (rattachement au module Vente — à venir).',
  CONSOMMATION_INTERNE: 'Consommation interne (siège, production, services généraux).',
  DON: 'Produit donné (cadeau client, échantillon, action sociale, don interne).',
};

export const COULEURS_TYPE_SORTIE: Record<TypeSortie, { bg: string; text: string }> = {
  DISTRIBUTION_AGENCE_SITE_CLIENT: { bg: 'bg-sky-100',    text: 'text-sky-700' },
  DISTRIBUTION_CHANTIER:           { bg: 'bg-amber-100',  text: 'text-amber-700' },
  VENTE_PRODUIT:                   { bg: 'bg-rose-100',   text: 'text-rose-700' },
  CONSOMMATION_INTERNE:            { bg: 'bg-slate-200',  text: 'text-slate-700' },
  DON:                             { bg: 'bg-purple-100', text: 'text-purple-700' },
};

export const ORDRE_TYPES_SORTIE: TypeSortie[] = [
  'DISTRIBUTION_AGENCE_SITE_CLIENT', 'DISTRIBUTION_CHANTIER', 'VENTE_PRODUIT', 'CONSOMMATION_INTERNE', 'DON',
];

// ─── Nature des dons (7.5 — analyse des consommations) ──────────────────────

export const LIBELLES_NATURE_DON: Record<NatureDon, string> = {
  CADEAU_CLIENT: 'Cadeau client',
  ECHANTILLON: 'Échantillon',
  ACTION_SOCIALE: 'Action sociale',
  DON_INTERNE_EMPLOYE: 'Don interne employé',
};

export const DESCRIPTIONS_NATURE_DON: Record<NatureDon, string> = {
  CADEAU_CLIENT: 'Produit offert à un client dans le cadre de la relation commerciale.',
  ECHANTILLON: 'Échantillon remis à des fins de démonstration ou d’essai.',
  ACTION_SOCIALE: 'Don dans le cadre d’une action sociale ou caritative.',
  DON_INTERNE_EMPLOYE: 'Produit offert à un employé (avantage en nature).',
};

export const COULEURS_NATURE_DON: Record<NatureDon, { bg: string; text: string }> = {
  CADEAU_CLIENT:       { bg: 'bg-purple-100', text: 'text-purple-700' },
  ECHANTILLON:         { bg: 'bg-fuchsia-100', text: 'text-fuchsia-700' },
  ACTION_SOCIALE:      { bg: 'bg-pink-100',   text: 'text-pink-700' },
  DON_INTERNE_EMPLOYE: { bg: 'bg-violet-100', text: 'text-violet-700' },
};

export const ORDRE_NATURES_DON: NatureDon[] = [
  'CADEAU_CLIENT', 'ECHANTILLON', 'ACTION_SOCIALE', 'DON_INTERNE_EMPLOYE',
];

// ─── Destinataire d'un bon de sortie ────────────────────────────────────────

export const LIBELLES_TYPE_DESTINATAIRE: Record<TypeDestinataire, string> = {
  SITE: 'Site / agence',
  AGENT: 'Agent',
  CLIENT: 'Client externe',
};

export const ORDRE_TYPES_DESTINATAIRE: TypeDestinataire[] = ['SITE', 'AGENT', 'CLIENT'];

// ─── Statuts de bon (workflow) ──────────────────────────────────────────────

export const LIBELLES_STATUT_BON: Record<StatutBon, string> = {
  BROUILLON: 'Brouillon',
  SOUMIS: 'Soumis',
  VALIDE: 'Validé',
  EFFECTIF: 'Effectif',
  REFUSE: 'Refusé',
  ANNULE: 'Annulé',
  ABANDONNE: 'Abandonné',
};

export const COULEURS_STATUT_BON: Record<StatutBon, { bg: string; text: string; dot: string }> = {
  BROUILLON: { bg: 'bg-slate-100',   text: 'text-slate-700',   dot: 'bg-slate-400' },
  SOUMIS:    { bg: 'bg-amber-100',   text: 'text-amber-700',   dot: 'bg-amber-500' },
  VALIDE:    { bg: 'bg-blue-100',    text: 'text-blue-700',    dot: 'bg-blue-500' },
  EFFECTIF:  { bg: 'bg-green-100',   text: 'text-green-700',   dot: 'bg-green-500' },
  REFUSE:    { bg: 'bg-red-100',     text: 'text-red-700',     dot: 'bg-red-500' },
  ANNULE:    { bg: 'bg-rose-100',    text: 'text-rose-800',    dot: 'bg-rose-600' },
  ABANDONNE: { bg: 'bg-zinc-100',    text: 'text-zinc-500',    dot: 'bg-zinc-400' },
};

/**
 * Ordre d'affichage des colonnes du Kanban de workflow : statuts du circuit seulement. Les bons
 * annulés ou abandonnés (refonte V3, 1b) sont renvoyés par le serveur mais n'y ont pas de colonne.
 */
export const ORDRE_STATUTS_BON: StatutBon[] = [
  'BROUILLON', 'SOUMIS', 'VALIDE', 'EFFECTIF', 'REFUSE',
];

/** Statuts proposés dans le filtre des listes de bons : circuit + statuts clos. */
export const STATUTS_FILTRE_BON: StatutBon[] = [...ORDRE_STATUTS_BON, 'ANNULE', 'ABANDONNE'];

export const LIBELLES_ACTION_WORKFLOW: Record<ActionWorkflow, string> = {
  CREATION: 'Création',
  MODIFICATION: 'Modification',
  SOUMISSION: 'Soumission',
  VALIDATION: 'Validation',
  REFUS: 'Refus',
  REPRISE: 'Reprise après refus',
  EFFECTIF: 'Mouvement effectif',
  ANNULATION: 'Annulation',
  ABANDON: 'Abandon du brouillon',
};

export const COULEURS_ACTION_WORKFLOW: Record<ActionWorkflow, string> = {
  CREATION: 'bg-slate-400',
  MODIFICATION: 'bg-slate-500',
  SOUMISSION: 'bg-amber-500',
  VALIDATION: 'bg-blue-500',
  REFUS: 'bg-red-500',
  REPRISE: 'bg-orange-500',
  EFFECTIF: 'bg-green-500',
  ANNULATION: 'bg-rose-600',
  ABANDON: 'bg-zinc-400',
};

// ─── Plafonds & dotation ────────────────────────────────────────────────────

export const LIBELLES_GRANULARITE_PLAFOND: Record<GranularitePlafond, string> = {
  PRODUIT: 'Produit',
  CATEGORIE: 'Catégorie',
};

export const LIBELLES_SENS_ECART_DOTATION: Record<SensEcartDotation, string> = {
  SUR_CONSOMMATION: 'Sur-consommation',
  SOUS_CONSOMMATION: 'Sous-consommation',
  CONFORME: 'Conforme',
};

export const COULEURS_SENS_ECART_DOTATION: Record<SensEcartDotation, { bg: string; text: string }> = {
  SUR_CONSOMMATION:  { bg: 'bg-red-100',    text: 'text-red-700' },
  SOUS_CONSOMMATION: { bg: 'bg-amber-100',  text: 'text-amber-700' },
  CONFORME:          { bg: 'bg-green-100',  text: 'text-green-700' },
};

// ─── Topics WebSocket (validations stock) ───────────────────────────────────

/** Broadcast : un bon est soumis / une décision est rendue. */
export const TOPIC_STOCK_VALIDATIONS = '/topic/stock-validations';
/** Notification ciblée vers le validateur (Responsable Achats) ou superviseur. */
export const QUEUE_NOTIFICATIONS_STOCK = '/user/queue/notifications-stock';

// ─── Paramètres du contrôle des mouvements ──────────────────────────────────

export const PARAMETRES_CONTROLE_MOUVEMENTS = {
  /** Préfixe des numéros de bon d'entrée (BE-AAAAMMJJ-XXX). */
  prefixeBonEntree: 'BE',
  /** Préfixe des numéros de bon de sortie (BS-AAAAMMJJ-XXX). */
  prefixeBonSortie: 'BS',
  /** Nombre de mois affichés par défaut dans les courbes d'évolution. */
  nbMoisEvolutionDefaut: 12,
  /**
   * Profondeur de l'historique de sorties affiché par l'éditeur de lignes du bon de sortie,
   * en **mois complets** — le mois en cours, partiel, est exclu.
   */
  moisHistoriqueSorties: 3,
};

// ════════════════════════════════════════════════════════════════════════════
// 7.5 Analyse des consommations
// ════════════════════════════════════════════════════════════════════════════

// ─── Statuts de chantier ────────────────────────────────────────────────────

export const LIBELLES_STATUT_CHANTIER: Record<StatutChantier, string> = {
  EN_COURS: 'En cours',
  CLOTURE: 'Clôturé',
};

export const COULEURS_STATUT_CHANTIER: Record<StatutChantier, { bg: string; text: string; dot: string }> = {
  EN_COURS: { bg: 'bg-blue-100',  text: 'text-blue-700',  dot: 'bg-blue-500' },
  CLOTURE:  { bg: 'bg-green-100', text: 'text-green-700', dot: 'bg-green-500' },
};

export const ORDRE_STATUTS_CHANTIER: StatutChantier[] = ['EN_COURS', 'CLOTURE'];

// ─── Axes d'analyse (filtres croisés & comparatif) ──────────────────────────

/** Codes couleur d'un écart d'évolution (vert = baisse / OK, rouge = hausse / dérive). */
export const COULEURS_ECART = {
  hausse:  { bg: 'bg-red-50',    text: 'text-red-700',    cell: 'bg-red-100' },
  alerte:  { bg: 'bg-amber-50',  text: 'text-amber-700',  cell: 'bg-amber-100' },
  baisse:  { bg: 'bg-green-50',  text: 'text-green-700',  cell: 'bg-green-100' },
  neutre:  { bg: 'bg-slate-50',  text: 'text-slate-600',  cell: 'bg-white' },
};

// ─── Paramètres de l'analyse des consommations ──────────────────────────────

export const PARAMETRES_ANALYSE_CONSO = {
  /** Nombre d'éléments du top produits / bénéficiaires. */
  topProduits: 10,
  /** Nombre de mois affichés par défaut dans les courbes d'évolution. */
  nbMoisDefaut: 12,
  /** Pagination par défaut des tables analytiques. */
  pageSize: 20,
  /** Clé localStorage des requêtes favorites des filtres croisés. */
  cleFavorisLocalStorage: 'stockv2.analyse.favoris',
};

