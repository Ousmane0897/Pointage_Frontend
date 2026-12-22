/**
 * Modèles pour les Matières Premières (MP) chimiques — Module Production
 * Chimie (5.1).
 *
 * Service dédié `stock-chimie.service.ts`, totalement INDÉPENDANT du module
 * Stock existant (collection MongoDB dédiée côté backend, à confirmer dans
 * la session backend ultérieure).
 */

export type Unite = 'KG' | 'G' | 'L' | 'ML' | 'PIECE';

export interface MatierePremiere {
  id?: string;
  /** Article du catalogue (1e) : code, nom et unité sont lus dans l'article, jamais saisis ici. */
  articleId?: string;
  code: string;                  // lecture seule (article)
  nom: string;                   // lecture seule (article)
  unite: Unite;                  // lecture seule (unité chimie de l'article)
  seuilCritique: number;         // alerte si quantité en stock passe sous ce seuil
  /** Fournisseur lu dans l'article (1f), en lecture seule ; il se choisit sur l'article. */
  fournisseur?: string;
  fournisseurId?: string;
  /** Ancien fournisseur saisi sur la fiche avant 1f. */
  fournisseurOrigine?: string;
  matiereActivePct?: number;     // concentration en actif (%, 0–100) — nombre, jamais texte
  compterDansMa?: boolean;       // la MP entre dans le calcul de matière active d'une formule (Fonction A)
  ficheSecuriteUrl?: string;
  ficheSecuriteNom?: string;
  quantiteEnStock: number;       // dénormalisé pour affichage rapide
  actif: boolean;                // lecture seule : /desactiver et /reactiver (1e)
  motifDesactivation?: string;
  remarque?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FiltreMatierePremiere {
  q?: string;                    // recherche libre (code/nom)
  sousSeuilCritique?: boolean;
  actif?: boolean;
}
