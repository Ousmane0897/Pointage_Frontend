/**
 * Paramètres datés et listes de choix (lot 1 / 1c, décision D7). Les valeurs vivent côté serveur
 * (`/api/parametres`, `/api/listes-choix`) : le front ne garde aucune valeur de seuil.
 */

export type TypeParametre = 'ENTIER' | 'DECIMAL' | 'DUREE' | 'BOOLEEN' | 'BAREME' | 'JSON' | 'TEXTE' | 'ENUM';
export type OrigineVersion = 'SAISIE' | 'MIGRATION' | 'PROPOSITION_CDC';
export type StatutVersion = 'EN_VIGUEUR' | 'FUTURE' | 'PASSEE' | 'ANNULEE';
export type ModuleParametres = 'entreprise' | 'rh' | 'terrain' | 'stock' | 'productionChimie' | 'fichiers';

/** Valeurs en vigueur d'un module, par clé. */
export type ValeursParametres = Record<string, unknown>;

export interface DefinitionParametre {
  cle: string;
  libelle: string;
  module: ModuleParametres;
  type: TypeParametre;
  unite: string | null;
  min: number | null;
  max: number | null;
  valeurParDefaut: unknown;
  valeursPermises: string[];
  dateReference: string;
  premierDuMois: boolean;
  editableDansSeuils: boolean;
  ecranModule: string | null;
  droitSaisie: string;
}

export interface AnnulationVersion {
  par: string | null;
  parNom: string | null;
  le: string | null;
  motif: string | null;
}

export interface VersionParametre {
  id: string;
  cle: string;
  valeur: unknown;
  /** yyyy-MM-dd */
  dateEffet: string;
  saisiPar: string | null;
  saisiParNom: string | null;
  saisiLe: string | null;
  motif: string | null;
  origine: OrigineVersion;
  statut: StatutVersion;
  annulation: AnnulationVersion | null;
}

export interface ProgrammationParametre {
  valeur: unknown;
  /** yyyy-MM-dd */
  dateEffet: string;
  motif: string;
}

export type StatutElementListe = 'PROPOSE' | 'A_VENIR' | 'CLOTURE';

export interface ElementListe {
  id: string;
  liste: string;
  code: string;
  libelle: string;
  ordre: number;
  dateDebut: string;
  dateFin: string | null;
  attributs: Record<string, unknown> | null;
  statut: StatutElementListe;
  motifCloture: string | null;
}

export interface ListeChoix {
  id: string;
  libelle: string;
  module: ModuleParametres;
  attributs: string[];
  elements: ElementListe[];
}

export interface ElementListePayload {
  code?: string;
  libelle: string;
  ordre?: number | null;
  attributs?: Record<string, unknown>;
  dateDebut?: string;
}

/** Clés du module Stock lues par les écrans (miroir de `DefinitionsParametres.Stock` côté serveur). */
export const CLES_STOCK = {
  seuilDerivePct: 'stock.valorisation.seuilDerivePct',
  seuilDeriveCritiquePct: 'stock.valorisation.seuilDeriveCritiquePct',
  margeMiniPct: 'stock.valorisation.margeMiniPct',
  ecartCoutAnormalPct: 'stock.valorisation.ecartCoutAnormalPct',
  dormance: 'stock.tableauBord.dormance',
  approNbMois: 'stock.appro.nbMoisConsommation',
  ecartInventaireDefautPct: 'stock.inventaire.seuilEcartJustificationDefautPct',
  plafondAlertePct: 'stock.plafonds.seuilAlertePct',
  plafondDepassementPct: 'stock.plafonds.seuilDepassementPct',
  surconsommationPct: 'stock.analyse.seuilSurconsommationPct',
} as const;
