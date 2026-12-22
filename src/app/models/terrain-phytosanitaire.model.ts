/**
 * Modèles pour le Suivi Phytosanitaire — Module Exploitation Terrain (5.2).
 *
 * Traçabilité réglementaire des applications phytosanitaires : qui a
 * appliqué quoi (produit homologué + dose), où (zone traitée), quand.
 * Alertes pour les délais de réentrée et de nouvelle application.
 */

export type CategoriePhyto =
  | 'HERBICIDE'
  | 'INSECTICIDE'
  | 'FONGICIDE'
  | 'RODENTICIDE'
  | 'DESINFECTANT'
  | 'AUTRE';

export interface ProduitPhytosanitaire {
  id?: string;
  /** Article du catalogue (1e, famille consommables) : le nom commercial est son libellé. */
  articleId?: string;
  articleCode?: string;           // lecture seule
  nomCommercial: string;          // lecture seule (libellé de l'article), jamais envoyé
  matiereActive?: string;
  categorie: CategoriePhyto;
  numeroHomologation: string;          // obligatoire — conformité réglementaire
  doseRecommandee?: string;            // ex: "5 L/ha"
  delaiReentreeHeures?: number;        // délai avant retour sur zone
  delaiAvantNouvelleApplicationJours?: number;
  /** Fournisseur lu dans l'article (1f), en lecture seule. */
  fournisseur?: string;
  fdsUrl?: string;                     // fiche de données sécurité (PDF)
  actif: boolean;                      // lecture seule : /desactiver et /reactiver (1e)
  motifDesactivation?: string;
  createdAt?: string;
}

/** Corps envoyé à la création ou la modification (1e) : sans nom commercial ni statut. */
export type ProduitPhytoEnvoye = Omit<ProduitPhytosanitaire, 'nomCommercial' | 'actif' | 'motifDesactivation' | 'articleCode' | 'fournisseur'>;

export type StatutApplicationPhyto =
  | 'PLANIFIEE'
  | 'EN_COURS'
  | 'EFFECTUEE'
  | 'ANNULEE';

export interface ZoneTraitement {
  libelle: string;                     // ex: "Pelouse Nord"
  surfaceM2?: number;
  description?: string;
}

export interface ApplicationPhyto {
  id?: string;
  numero: string;                      // ex: PHYTO-20260526-001

  // Site
  siteId: string;
  siteCode?: string;
  siteNom?: string;

  // Agent
  employeId: string;
  employeMatricule?: string;
  employeNom?: string;

  // Produit
  produitId: string;
  produitNomCommercial?: string;
  produitNumeroHomologation?: string;
  doseAppliquee: number;
  doseUnite: string;                   // L, mL, kg, g
  zoneTraitee: ZoneTraitement;

  // Conditions
  dateApplication: string;             // ISO
  conditionsMeteo?: string;            // libre — ex: "Ensoleillé, vent 5 km/h"
  temperatureC?: number;

  statut: StatutApplicationPhyto;
  commentaire?: string;

  // Délais réglementaires calculés
  dateFinReentree?: string;            // dateApplication + delaiReentreeHeures
  dateProchaineApplicationAutorisee?: string;

  createdAt?: string;
  updatedAt?: string;
}

export interface AlerteDelaiPhyto {
  applicationId: string;
  type: 'REENTREE_ACTIVE' | 'NOUVELLE_APPLICATION_INTERDITE';
  siteId: string;
  siteNom?: string;
  zoneTraitee?: string;
  produitNom?: string;
  dateFinContrainte: string;
  heuresRestantes: number;
}

export interface FiltreApplicationPhyto {
  dateDebut?: string;
  dateFin?: string;
  siteId?: string;
  employeId?: string;
  produitId?: string;
  categorie?: CategoriePhyto;
  statut?: StatutApplicationPhyto;
}
