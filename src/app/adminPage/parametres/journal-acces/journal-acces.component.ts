import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';

import { JournalAccesService } from '../../../api/services/journal-acces.service';
import { EntreeAcces } from '../../../api/models/entree-acces';
import { messageErreurServeur } from '../message-erreur';

export type TypeAcces = NonNullable<EntreeAcces['type']>;

/** Libellés des événements du journal des accès (ordre d'affichage du filtre). */
export const LIBELLES_ACCES: Record<TypeAcces, string> = {
  CONNEXION_REUSSIE: 'Connexion réussie',
  CONNEXION_ECHOUEE: 'Connexion échouée',
  CONNEXION_COMPTE_VERROUILLE: 'Connexion sur compte verrouillé',
  CONNEXION_COMPTE_DESACTIVE: 'Connexion sur compte désactivé',
  VERROUILLAGE: 'Verrouillage',
  RAFRAICHISSEMENT_REFUSE: 'Rafraîchissement refusé',
  REUTILISATION_JETON: 'Réutilisation de jeton',
  DECONNEXION: 'Déconnexion',
  ACCES_REFUSE: 'Accès refusé',
  CREATION_COMPTE: 'Création de compte',
  MODIFICATION_DROITS: 'Modification des droits',
  DESACTIVATION_COMPTE: 'Désactivation de compte',
  REACTIVATION_COMPTE: 'Réactivation de compte',
  DESACTIVATION_PROGRAMMEE: 'Désactivation programmée',
  REINITIALISATION_MOT_DE_PASSE: 'Réinitialisation du mot de passe',
  MODIFICATION_PROFIL: 'Modification de profil',
  CREATION_PROFIL: 'Création de profil',
  EXPORT: 'Export',
  RAPPROCHEMENT_COMPTE: 'Rapprochement de compte',
  CONSULTATION_FICHIER: 'Consultation de fichier',
  DEUXIEME_FACTEUR_ENVOYE: 'Code de connexion envoyé',
  DEUXIEME_FACTEUR_REUSSI: 'Code de connexion accepté',
  DEUXIEME_FACTEUR_ECHOUE: 'Code de connexion faux',
  DEUXIEME_FACTEUR_EXPIRE: 'Code de connexion expiré',
  DEUXIEME_FACTEUR_LIMITE: "Envois de code limités",
  DEUXIEME_FACTEUR_INDISPONIBLE: 'Double authentification indisponible (aucun fournisseur SMS)',
  TELEPHONE_REQUIS: 'Connexion refusée : aucun numéro de sécurité',
  MODIFICATION_TELEPHONE_SECURITE: 'Modification du numéro de sécurité',
};

/** Événements signalés en rouge (échecs, refus, soupçon de vol de jeton). */
const ALERTES: ReadonlySet<TypeAcces> = new Set<TypeAcces>([
  'CONNEXION_ECHOUEE', 'CONNEXION_COMPTE_VERROUILLE', 'CONNEXION_COMPTE_DESACTIVE',
  'VERROUILLAGE', 'RAFRAICHISSEMENT_REFUSE', 'REUTILISATION_JETON', 'ACCES_REFUSE',
  'DEUXIEME_FACTEUR_ECHOUE', 'DEUXIEME_FACTEUR_LIMITE', 'TELEPHONE_REQUIS',
]);

/**
 * Paramètres et accès › Journal des accès (lot 1 / 1g) : lecture seule (`parametres.journaux`).
 * Connexions, refus, verrouillages, changements de comptes et de profils, exports.
 */
@Component({
  selector: 'app-journal-acces',
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './journal-acces.component.html',
})
export class JournalAccesComponent implements OnInit {

  private readonly api = inject(JournalAccesService);

  readonly LIBELLES = LIBELLES_ACCES;
  readonly TYPES = Object.keys(LIBELLES_ACCES) as TypeAcces[];
  readonly TAILLE = 50;

  entrees: EntreeAcces[] = [];
  total = 0;
  page = 0;
  chargement = false;
  erreur: string | null = null;

  filtre: { type: TypeAcces | ''; du: string; au: string } = { type: '', du: '', au: '' };

  ngOnInit(): void {
    this.charger();
  }

  get nombrePages(): number {
    return Math.max(1, Math.ceil(this.total / this.TAILLE));
  }

  rechercher(): void {
    this.page = 0;
    this.charger();
  }

  aller(page: number): void {
    if (page < 0 || page >= this.nombrePages) return;
    this.page = page;
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.api.rechercher({
      type: this.filtre.type || undefined,
      // Instants ISO attendus par le serveur ; Africa/Dakar = UTC, journées pleines.
      du: this.filtre.du ? `${this.filtre.du}T00:00:00Z` : undefined,
      au: this.filtre.au ? `${this.filtre.au}T23:59:59.999Z` : undefined,
      page: this.page,
      size: this.TAILLE,
    }).subscribe({
      next: r => {
        this.entrees = r.content ?? [];
        this.total = r.totalElements ?? 0;
        this.chargement = false;
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = messageErreurServeur(e, 'Chargement du journal impossible.');
        this.chargement = false;
      },
    });
  }

  libelle(e: EntreeAcces): string {
    return e.type ? this.LIBELLES[e.type] ?? e.type : '—';
  }

  estAlerte(e: EntreeAcces): boolean {
    return !!e.type && ALERTES.has(e.type);
  }

  /** Qui : l'auteur de l'action, à défaut l'identifiant saisi (connexion d'un inconnu). */
  qui(e: EntreeAcces): string {
    return e.auteurNom || e.identifiantSaisi || '—';
  }

  details(e: EntreeAcces): string {
    const d = e.details ?? {};
    const parties = Object.entries(d).map(([k, v]) => `${k} : ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
    if (e.motif) parties.unshift(e.motif);
    return parties.join(' · ');
  }
}
