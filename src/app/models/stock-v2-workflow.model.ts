/**
 * Modèles du Workflow de validation — Module Stock v2 / 7.4 Contrôle des mouvements.
 *
 * Le workflow est porté par un document « Bon » multi-lignes (BonEntree /
 * BonSortie). Cycle de vie strict :
 *   BROUILLON → SOUMIS → VALIDE → EFFECTIF   (ou → REFUSE)
 *
 * Un bon de **sortie** REFUSE n'est pas terminal : son créateur peut le
 * « reprendre » (REFUSE → BROUILLON, action d'historique `REPRISE`) pour le
 * corriger et le renvoyer dans le circuit. L'historique du cycle refusé est
 * conservé. Les bons d'entrée, eux, restent terminaux sur un refus.
 *
 * Refonte V3 (lot 1 / 1b) : un bon ne se supprime plus. Un brouillon s'**abandonne**
 * (BROUILLON → ABANDONNE, conservé) ; un bon EFFECTIF s'**annule** avec un motif
 * (EFFECTIF → ANNULE, super-admin) et le serveur passe les mouvements inverses. Le numéro
 * (`reference`) n'est attribué qu'à la validation : il est nul en brouillon, et
 * `libelleNumero` donne toujours un libellé affichable (`BROUILLON-xxxxxx` sinon).
 *
 * Aucun mouvement de stock 7.3 n'est généré tant que le bon n'est pas passé
 * EFFECTIF (déclenché côté serveur à la validation). L'auteur de chaque action
 * est déduit du JWT côté serveur et dénormalisé dans l'historique.
 */

/** Statut du cycle de vie d'un bon (entrée ou sortie). */
export type StatutBon =
  | 'BROUILLON'
  | 'SOUMIS'
  | 'VALIDE'
  | 'EFFECTIF'
  | 'REFUSE'
  | 'ANNULE'      // bon EFFECTIF annulé (mouvements inverses passés), conservé
  | 'ABANDONNE';  // brouillon abandonné, conservé

/** Action tracée dans l'historique du workflow. */
export type ActionWorkflow =
  | 'CREATION'
  | 'MODIFICATION'
  | 'SOUMISSION'
  | 'VALIDATION'
  | 'REFUS'
  | 'REPRISE'
  | 'EFFECTIF'
  | 'ANNULATION'
  | 'ABANDON';

/** Statuts terminaux qui ne sont plus dans le circuit de validation. */
export const STATUTS_BON_CLOS: readonly StatutBon[] = ['ANNULE', 'ABANDONNE'];

/** Auteur d'une action de pièce : identifiant de compte + nom figé au moment de l'action. */
export interface AuteurInstantane {
  compteId?: string;
  nom?: string;
}

/** Bloc d'annulation d'une pièce validée (bon EFFECTIF, inventaire clôturé). */
export interface AnnulationPiece {
  par?: AuteurInstantane;
  le?: string;              // ISO complet
  motif: string;
  pieceCorrectiveId?: string;
}

/** Bloc d'abandon d'un brouillon. */
export interface AbandonPiece {
  par?: AuteurInstantane;
  le?: string;              // ISO complet
}

/** Sens d'un bon, utilisé par le tableau de workflow unifié. */
export type SensBon = 'ENTREE' | 'SORTIE';

/** Entrée d'historique : qui a fait quoi, quand, avec quel commentaire. */
export interface HistoriqueWorkflow {
  action: ActionWorkflow;
  auteur?: string;          // dénormalisé (nom) — renseigné serveur via JWT
  date: string;             // ISO complet
  commentaire?: string;
}

/** Corps des transitions de décision (commentaire requis pour le refus). */
export interface DecisionWorkflowPayload {
  commentaire?: string;
}

/**
 * Charge utile des notifications temps réel de validation
 * (`/topic/stock-validations` en broadcast, `/user/queue/notifications-stock`
 * ciblée vers le validateur Responsable Achats).
 */
export interface NotificationValidationStock {
  type: 'BON_SOUMIS' | 'BON_VALIDE' | 'BON_REFUSE' | 'BON_EFFECTIF' | 'BON_ANNULE' | 'INFO';
  sens: SensBon;
  bonId: string;
  reference: string | null;
  titre: string;
  message: string;
  dateEmission: string;
}

/**
 * Ligne unifiée affichée dans le tableau de workflow (Kanban) — agrège les
 * bons d'entrée et de sortie en attente / traités.
 */
export interface BonWorkflow {
  id: string;
  reference: string | null;  // nul en brouillon (numéro attribué à la validation)
  libelleNumero?: string;    // numéro, ou BROUILLON-xxxxxx
  sens: SensBon;
  statut: StatutBon;
  date: string;
  libelleType: string;       // libellé du TypeEntree / TypeSortie
  siteNom?: string;          // destination (entrée) ou source (sortie)
  destinataireNom?: string;  // sorties uniquement
  demandeurNom?: string;
  creeParEmail?: string;     // auteur réel (JWT serveur) — habilitations 7.4
  validateurNom?: string;
  nbLignes: number;
  montantTotal?: number;
  motifRefus?: string;
  annulation?: AnnulationPiece | null;
  abandon?: AbandonPiece | null;
}
