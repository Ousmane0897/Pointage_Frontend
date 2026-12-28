import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';

import { FichierDto } from '../../api/models/fichier-dto';
import { ParametresService, nombreParametre } from '../../services/parametres.service';

/**
 * Outils communs des fichiers (lot 1 / 1i, backend `docs/refonte/1i-fichiers.md`).
 *
 * Le contenu est servi par l'API avec le jeton (jamais par un lien direct) : un fichier se lit en
 * blob, puis s'affiche ou se télécharge par une URL locale. Le serveur reste juge du type et de la
 * taille (415 `TYPE_NON_ADMIS`, 413 `TROP_VOLUMINEUX`) : les contrôles d'ici évitent seulement un
 * envoi inutile.
 */

export type CategorieFichier = NonNullable<FichierDto['categorie']>;
export type TypeProprietaireFichier = NonNullable<FichierDto['proprietaireType']>;

const PDF = 'application/pdf';
const IMAGES = ['image/jpeg', 'image/png', 'image/webp'];

/** Types admis par catégorie : copie de `CategorieFichier` du serveur (règle de format, pas un seuil). */
export const TYPES_ADMIS: Record<CategorieFichier, readonly string[]> = {
  PHOTO: IMAGES,
  SIGNATURE: ['image/png', 'image/jpeg'],
  CONTRAT: [PDF],
  DOCUMENT_RH: [PDF, ...IMAGES],
  JUSTIFICATIF: [PDF, ...IMAGES],
  PIECE_SANCTION: [PDF, ...IMAGES],
  FDS: [PDF],
  FICHE_TECHNIQUE: [PDF],
  CAHIER_DES_CHARGES: [PDF],
  AUTRE: [PDF, ...IMAGES],
};

export const LIBELLES_CATEGORIE: Record<CategorieFichier, string> = {
  PHOTO: 'Photo',
  SIGNATURE: 'Signature',
  CONTRAT: 'Contrat',
  DOCUMENT_RH: 'Document RH',
  JUSTIFICATIF: 'Justificatif',
  PIECE_SANCTION: 'Pièce de sanction',
  FDS: 'Fiche de données de sécurité',
  FICHE_TECHNIQUE: 'Fiche technique',
  CAHIER_DES_CHARGES: 'Cahier des charges',
  AUTRE: 'Pièce jointe',
};

export const LIBELLES_PROPRIETAIRE: Record<TypeProprietaireFichier, string> = {
  DOSSIER_EMPLOYE: 'Fiche du Personnel',
  CONTRAT_RH: 'Contrat de travail',
  DOCUMENT_EMPLOYE: 'Document RH',
  ABSENCE: 'Absence',
  SANCTION: 'Sanction',
  ARTICLE: 'Article',
  MATIERE_PREMIERE: 'Matière première',
  CONTROLE_CHIMIE: 'Contrôle qualité (Chimie)',
  CONTROLE_TERRAIN: 'Contrôle (Terrain)',
  INTERVENTION: 'Intervention',
  SITE_CLIENT: 'Site client',
};

/**
 * Sous-rubrique dont la SAISIE ouvre le dépôt, le remplacement et le retrait d'une pièce libre :
 * même clé d'écriture que le registre du serveur (`ControleAccesFichier`). Le front masque ou
 * ouvre ; le serveur tranche (périmètre, sanctions réservées à la RH et à la Direction).
 */
export const CLE_ECRITURE: Record<TypeProprietaireFichier, string> = {
  DOSSIER_EMPLOYE: 'rh.dossierEmploye',
  CONTRAT_RH: 'rh.contrats',
  DOCUMENT_EMPLOYE: 'rh.documents',
  ABSENCE: 'rh.absences',
  SANCTION: 'rh.sanctions',
  ARTICLE: 'stock.catalogue',
  MATIERE_PREMIERE: 'productionChimie.matieresPremieres',
  CONTROLE_CHIMIE: 'productionChimie.controleQualite',
  CONTROLE_TERRAIN: 'terrain.controleQualite',
  INTERVENTION: 'terrain.interventions',
  SITE_CLIENT: 'terrain.sitesClients',
};

/** Sous-rubriques qui tranchent un fichier à vérifier (VALIDATION), une par type de propriétaire. */
export const CLES_FICHIERS_A_VERIFIER: readonly string[] = [...new Set(Object.values(CLE_ECRITURE))];

/** Paramètre daté de la taille maximale d'un fichier (module `fichiers`, lisible par tout compte). */
export const CLE_TAILLE_MAX_MO = 'fichiers.tailleMaxMo';

/** Taille maximale en vigueur, en Mo ; `undefined` si elle n'a pas pu être lue (le serveur juge alors seul). */
export function tailleMaxMo(parametres: ParametresService): Observable<number | undefined> {
  return parametres.valeurs('fichiers').pipe(
    map(v => nombreParametre(v, CLE_TAILLE_MAX_MO)),
    catchError(() => of(undefined)),
  );
}

/** Attribut `accept` d'un champ de fichier pour une catégorie. */
export function accept(categorie: CategorieFichier): string {
  return TYPES_ADMIS[categorie].join(',');
}

/**
 * Contrôle avant envoi : `null` si le fichier peut partir, sinon le message à afficher. Le type
 * annoncé par le navigateur peut être vide : le fichier part alors, le serveur reconnaît le type.
 */
export function controlerFichier(fichier: File, categorie: CategorieFichier, maxMo: number | undefined): string | null {
  if (fichier.type && !TYPES_ADMIS[categorie].includes(fichier.type)) {
    return `Type de fichier non admis pour « ${LIBELLES_CATEGORIE[categorie]} » (${formatsAdmis(categorie)}).`;
  }
  if (maxMo !== undefined && fichier.size > maxMo * 1024 * 1024) {
    return `Le fichier dépasse la taille maximale (${maxMo} Mo).`;
  }
  return null;
}

/** Formats admis, en clair (« PDF, JPEG, PNG, WEBP »). */
export function formatsAdmis(categorie: CategorieFichier): string {
  return TYPES_ADMIS[categorie].map(t => t.split('/')[1].toUpperCase()).join(', ');
}

/** Taille lisible (« 12 Ko », « 3,4 Mo »). */
export function formaterTaille(octets: number | null | undefined): string {
  if (octets === null || octets === undefined) return '—';
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

export function estImage(mimeType: string | null | undefined): boolean {
  return !!mimeType && mimeType.startsWith('image/');
}

export function estPdf(mimeType: string | null | undefined): boolean {
  return mimeType === PDF;
}

/** Enregistre un blob sous un nom, par une URL locale aussitôt libérée. */
export function telechargerBlob(blob: Blob, nom: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom || 'fichier';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Message d'un refus du serveur : 413 `TROP_VOLUMINEUX`, 415 `TYPE_NON_ADMIS`, 400 `CATEGORIE_NON_ADMISE`,
 * 409 `FICHIER_INACTIF`, 403, 404. Le message du serveur est repris quand il existe.
 */
export function messageErreurFichier(err: unknown, repli = 'Opération impossible sur le fichier.'): string {
  const e = err as HttpErrorResponse;
  const corps = e?.error as { message?: string; error?: string } | null | undefined;
  if (corps && typeof corps.message === 'string' && corps.message) return corps.message;
  switch (e?.status) {
    case 413: return 'Le fichier dépasse la taille maximale.';
    case 415: return "Ce type de fichier n'est pas admis.";
    case 403: return "Vous n'avez pas le droit d'effectuer cette opération.";
    case 404: return 'Fichier introuvable (il a peut-être été retiré).';
    default: return repli;
  }
}
