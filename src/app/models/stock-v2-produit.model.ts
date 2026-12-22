/**
 * Modèles du Catalogue produits — Module Stock v2 / 7.3 Stocks & Approvisionnement.
 *
 * Module entièrement neuf et indépendant : aucune réutilisation des modèles
 * de l'ancien stock ni de `production-*` (Production Chimie). Collection MongoDB
 * dédiée côté backend (`stock-v2/produits`).
 */

/** Nature de l'article (lot 1 / 1e) : un article DURABLE a une durée de vie. */
export type NatureArticle = 'CONSOMMABLE' | 'DURABLE';

/** Unité de mesure paramétrable (système d'unités multiples). */
export type UniteStock =
  | 'KG'
  | 'G'
  | 'L'
  | 'ML'
  | 'PIECE'
  | 'M2'
  | 'M3'
  | 'METRE'
  | 'CARTON'
  | 'LOT';

export interface Produit {
  id?: string;
  code: string;                  // unique
  libelle: string;
  /** Code de la famille (liste `stock.famillesArticles`), remplace l'ancien type (1e). */
  famille: string;
  familleLibelle?: string;       // lecture seule
  nature?: NatureArticle;
  dureeVieMois?: number;         // obligatoire si DURABLE
  stockSecurite?: number;
  suiviParLot?: boolean;
  categorieId?: string;
  categorieLibelle?: string;     // dénormalisé pour affichage rapide
  sousCategorie?: string;        // niveau libre additionnel
  unite: UniteStock;
  /** Raison sociale recopiée de la fiche fournisseur par le serveur (1f) : jamais envoyée. */
  fournisseurPrincipal?: string;
  /** Fiche du fournisseur principal (1f), facultative. */
  fournisseurPrincipalId?: string;
  seuilAlerte: number;           // seuil d'alerte global (peut être affiné par site dans EtatStock)
  prixUnitaire: number;          // FCFA — coût unitaire courant (statique si FIXE, calculé si CUMP/DERNIER_PRIX en 7.6)
  // ─── Valorisation financière 7.6 (optionnels, rétrocompatibles) ───
  // Écrits via les endpoints dédiés 7.6 (PATCH), jamais via le formulaire produit.
  methodeValorisation?: 'CUMP' | 'DERNIER_PRIX' | 'FIXE';  // override produit ; absent ⇒ hérite du global (FIXE par défaut)
  prixVente?: number;            // FCFA — prix de vente unitaire (marges 7.6)
  photoUrl?: string;
  photoNom?: string;
  ficheTechniqueUrl?: string;
  ficheTechniqueNom?: string;
  ficheTechniqueMimeType?: string;
  quantiteTotale?: number;       // dénormalisé : somme tous sites (affichage liste)
  actif: boolean;                // lecture seule : /desactiver et /reactiver (1e)
  motifDesactivation?: string;
  remarque?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FiltreProduit {
  q?: string;                    // recherche libre (code / libellé / fournisseur)
  famille?: string;
  categorieId?: string;
  fournisseur?: string;
  sousSeuil?: boolean;           // produits sous le seuil d'alerte
  actif?: boolean;
}
