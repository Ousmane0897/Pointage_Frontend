/**
 * Modèles du Bon de sortie numérique — Module Stock v2 / 7.4.
 *
 * Document multi-lignes numéroté (BS-AAAAMMJJ-XXX, séquence atomique serveur).
 * Une fois VALIDE/EFFECTIF, le backend génère les `MouvementStock` (type SORTIE)
 * correspondants qui décrémentent l'`EtatStock` de 7.3.
 *
 * Le destinataire référence un site (TerrainSiteClient, lecture seule), un agent
 * (DossierEmploye, lecture seule) ou un client externe (texte libre — module
 * Vente futur).
 */

import { UniteStock } from './stock-v2-produit.model';
import {
  AbandonPiece,
  AnnulationPiece,
  HistoriqueWorkflow,
  StatutBon,
} from './stock-v2-workflow.model';

/** Catégorisation stricte des sorties (enum figé — cf. stock.constants.ts). */
export type TypeSortie =
  | 'DISTRIBUTION_AGENCE_SITE_CLIENT'
  | 'DISTRIBUTION_CHANTIER'
  | 'VENTE_PRODUIT'
  | 'CONSOMMATION_INTERNE'
  | 'DON';

/**
 * Nature d'un don (renseignée uniquement si `type === 'DON'`).
 * Permet l'agrégation analytique des dons en 7.5 (comptabilité analytique / fiscalité).
 */
export type NatureDon =
  | 'CADEAU_CLIENT'
  | 'ECHANTILLON'
  | 'ACTION_SOCIALE'
  | 'DON_INTERNE_EMPLOYE';

export type TypeDestinataire = 'SITE' | 'AGENT' | 'CLIENT';

export interface Destinataire {
  type: TypeDestinataire;
  siteId?: string;           // si SITE — référentiel TerrainSiteClient (lecture seule)
  siteNom?: string;          // dénormalisé
  agentId?: string;          // si AGENT — DossierEmploye (lecture seule)
  agentNom?: string;         // dénormalisé
  /** Si CLIENT (1f) : fiche client ; la raison sociale (`clientNom`) est recopiée par le serveur. */
  clientId?: string;
  clientNom?: string;
}

export interface LigneBonSortie {
  produitId: string;
  produitCode?: string;      // dénormalisé
  produitLibelle?: string;   // dénormalisé
  unite?: UniteStock;        // dénormalisé
  quantite: number;
  prixUnitaire?: number;     // dénormalisé (FCFA)
  montant?: number;          // dénormalisé = quantite × prixUnitaire
}

export interface BonSortie {
  id?: string;
  reference?: string | null;     // BS-2026-0001, attribué à la validation (nul en brouillon)
  libelleNumero?: string;        // numéro, ou BROUILLON-xxxxxx : à afficher
  type: TypeSortie;
  date: string;                  // ISO yyyy-MM-dd
  // Site d'imputation de la sortie. Absent ⇒ site HORS RÉFÉRENTIEL (chantier, prestation
  // ponctuelle) dont le nom libre est dans `siteSourceNom`. Le stock sort de l'entrepôt unique
  // dans les deux cas.
  siteSourceId?: string;
  siteSourceNom?: string;        // dénormalisé (référentiel) ou saisi (hors référentiel)
  destinataire: Destinataire;
  motif?: string;                // motif de la sortie (texte libre)
  natureDon?: NatureDon;         // si type === 'DON' — pour l'analyse 7.5
  beneficiaireDon?: string;      // si type === 'DON' — bénéficiaire (texte libre)
  chantierId?: string;           // si type === 'DISTRIBUTION_CHANTIER' — entité Chantier (7.5)
  chantierReference?: string;    // dénormalisé
  lignes: LigneBonSortie[];
  statut: StatutBon;
  demandeurId?: string;
  demandeurNom?: string;         // dénormalisé
  // Auteur réel du bon — renseigné SERVEUR depuis le JWT à la création (jamais envoyé par
  // le client, absent de BonSortiePayload). Distinct du demandeur, qui est choisi dans le
  // formulaire. Sert aux habilitations (StockV2BonPermissionsService).
  creeParId?: string;
  creeParEmail?: string;
  creeParNom?: string;           // dénormalisé
  validateurId?: string;
  validateurNom?: string;        // dénormalisé
  commentaire?: string;          // note libre du bon
  motifRefus?: string;           // renseigné si REFUSE
  historique?: HistoriqueWorkflow[];
  annulation?: AnnulationPiece | null;
  abandon?: AbandonPiece | null;
  montantTotal?: number;         // dénormalisé
  createdAt?: string;
  updatedAt?: string;
}

export interface LigneBonSortiePayload {
  produitId: string;
  quantite: number;
}

export interface DestinatairePayload {
  type: TypeDestinataire;
  siteId?: string;
  agentId?: string;
  /** Fiche client (1f) : obligatoire pour un destinataire CLIENT ; le texte n'est plus lu. */
  clientId?: string;
}

export interface BonSortiePayload {
  type: TypeSortie;
  date: string;
  siteSourceId?: string;         // site du référentiel…
  siteSourceNom?: string;        // …ou, à défaut, nom d'un site hors référentiel (≤ 120 car.)
  destinataire: DestinatairePayload;
  motif?: string;
  natureDon?: NatureDon;         // si type === 'DON'
  beneficiaireDon?: string;      // si type === 'DON'
  chantierId?: string;           // si type === 'DISTRIBUTION_CHANTIER'
  lignes: LigneBonSortiePayload[];
  demandeurId?: string;
  commentaire?: string;
}

/** Longueur maximale d'un nom de site saisi hors référentiel (miroir de la règle serveur). */
export const LONGUEUR_MAX_SITE_LIBRE = 120;

/** Vrai si le site source du bon a été saisi en texte libre, hors référentiel. */
export function siteSourceHorsReferentiel(bon: Pick<BonSortie, 'siteSourceId' | 'siteSourceNom'>): boolean {
  return !bon.siteSourceId && !!bon.siteSourceNom;
}

export interface FiltreBonSortie {
  q?: string;                    // recherche libre (référence / destinataire)
  statut?: StatutBon;
  type?: TypeSortie;
  siteId?: string;               // site source
  dateDebut?: string;
  dateFin?: string;
}
