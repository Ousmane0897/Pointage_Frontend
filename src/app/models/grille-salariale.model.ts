/**
 * Modèle de données pour la Grille Salariale — Paie (6.3).
 *
 * Une CatégorieProfessionnelle regroupe un ensemble d'employés partageant
 * la même base de rémunération. Chaque employé est rattaché à une catégorie
 * qui fournit les valeurs par défaut pour son bulletin de paie.
 */

export interface PrimeCategorie {
  libelle: string;       // ex : "Prime de transport"
  montant: number;       // FCFA
  imposable: boolean;    // soumise à l'IR ?
  soumiseIpres: boolean; // soumise aux cotisations IPRES ?
  soumiseCss: boolean;   // soumise aux cotisations CSS ?
}

export interface IndemniteCategorie {
  libelle: string;       // ex : "Indemnité de logement"
  montant: number;       // FCFA
  imposable: boolean;
}

/**
 * Rubriques de retenues personnelles configurables sur la catégorie.
 * Ces rubriques diminuent le net à payer POST-cotisations (elles n'impactent
 * pas l'assiette IR/IPRES/CSS).
 */
export interface PretCategorie {
  libelle: string;
  montant: number;       // FCFA
  dureeMois: number;     // nombre de mois d'échelonnement
}

export interface AvanceCategorie {
  libelle: string;
  montant: number;       // FCFA
  dureeMois: number;
}

export interface RetenueCategorie {
  libelle: string;
  montant: number;       // FCFA — pas de durée
}

export type RegimeIpres = 'REGIME_GENERAL' | 'REGIME_COMPLEMENTAIRE';

/**
 * Version datée de la rémunération (lot 1 / 1f) : salaire de base, primes et indemnités en vigueur
 * à partir du 1er d'un mois. Le bulletin d'un mois lit la version en vigueur au 1er de ce mois.
 */
export interface VersionGrille {
  numero: number;
  dateEffet: string;               // ISO yyyy-MM-dd, toujours le 1er d'un mois
  salaireBase?: number;            // masqué sans SALAIRES
  primes?: PrimeCategorie[];
  indemnites?: IndemniteCategorie[];
  origine?: string;                // SAISIE, MIGRATION
  motif?: string;
  saisiParNom?: string;
  saisiLe?: string;
  enVigueur?: boolean;
  annulee?: boolean;
  motifAnnulation?: string;
  annuleeParNom?: string;
  annuleeLe?: string;
  _masques?: string[];
}

/** Nouvelle version (date d'effet au 1er d'un mois, jamais passée ; motif ≥ 10 caractères). */
export interface VersionGrilleRequest {
  dateEffet: string;
  salaireBase: number;
  primes: PrimeCategorie[];
  indemnites: IndemniteCategorie[];
  motif: string;
}

export interface CategorieProfessionnelle {
  id?: string;
  code: string;                    // ex : "CADRE", "EMPLOYE", unique
  libelle: string;                 // ex : "Cadre supérieur"
  description?: string;

  salaireBase: number;             // salaire de base mensuel en FCFA

  primes: PrimeCategorie[];        // liste libre, configurée par RH
  indemnites: IndemniteCategorie[];
  prets?: PretCategorie[];
  /** Nom du serveur (`avancesSurSalaire`) ; l'ancien `avances` n'était pas lu. */
  avancesSurSalaire?: AvanceCategorie[];
  retenues?: RetenueCategorie[];

  regimeIpres: RegimeIpres;        // détermine l'application du régime complémentaire
  tauxAtMp?: number;               // override optionnel du taux AT/MP (ex 0.05 pour secteur à risque)

  actif: boolean;                  // désactivation motivée (TOUT), jamais de suppression
  motifDesactivation?: string;
  /** Verrou optimiste (1f). */
  version?: number;
  /** Versions datées de la rémunération ; salaireBase, primes, indemnités = version en vigueur. */
  versions?: VersionGrille[];
  dateEffetEnVigueur?: string;
  prochaineDateEffet?: string;
  _masques?: string[];
  dateCreation?: string;
  dateModification?: string;
}

export interface FiltreGrilleSalariale {
  q?: string;                      // recherche libre (code/libellé)
  regimeIpres?: RegimeIpres;
  actif?: boolean;
}
