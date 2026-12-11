import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';

import { RapprochementsService } from '../../../api/services/rapprochements.service';
import { ComptesService } from '../../../api/services/comptes.service';
import { RapprochementCompteDto } from '../../../api/models/rapprochement-compte-dto';
import { DecisionRapprochementCompteRequest } from '../../../api/models/decision-rapprochement-compte-request';
import { ReferenceDto } from '../../../api/models/reference-dto';
import { DroitsService } from '../../../services/droits.service';
import { messageErreurServeur } from '../message-erreur';

type Statut = 'A_TRAITER' | 'TRAITE';
type Action = DecisionRapprochementCompteRequest['action'];

/** Motifs posés par la migration 0034 (et la 0025 pour les comptes sans fiche unique). */
export const LIBELLES_MOTIF_COMPTE: Record<string, string> = {
  AUCUNE_FICHE: 'Aucune fiche du Personnel ne correspond',
  FICHES_MULTIPLES: 'Plusieurs fiches correspondent',
  CRITERES_CONTRADICTOIRES: 'Les critères désignent des fiches différentes',
  FICHE_DEJA_LIEE: 'La fiche correspondante a déjà un compte',
  DECISION_NON_APPLICABLE: 'Décision du fichier non applicable',
};

export const LIBELLES_ACTION_COMPTE: Record<Action, string> = {
  LIER: 'Relier à une fiche du Personnel',
  EXTERNE: 'Accès externe (avec date de fin)',
  TECHNIQUE: 'Compte technique',
};

/**
 * Paramètres et accès › Rapprochement des comptes (lot 1 / 1d). Comptes repris de l'ancienne
 * version sans fiche du Personnel sûre : on les relie à une fiche, ou on les passe en accès externe
 * ou en compte technique. Lecture : `parametres.utilisateurs` ; décision : VALIDATION. Le serveur
 * reste seul juge (compte DIRECTION ou ADMIN réservé à DIRECTION, pas de décision sur son propre
 * compte, fiche déjà reliée) : ses refus sont affichés tels quels.
 */
@Component({
  selector: 'app-rapprochement-comptes',
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './rapprochement-comptes.component.html',
})
export class RapprochementComptesComponent implements OnInit {

  private readonly api = inject(RapprochementsService);
  private readonly comptesApi = inject(ComptesService);
  private readonly droits = inject(DroitsService);
  private readonly toastr = inject(ToastrService);

  readonly MOTIF_MIN = 10;
  readonly ACTIONS: Action[] = ['LIER', 'EXTERNE', 'TECHNIQUE'];
  readonly LIBELLES_ACTION = LIBELLES_ACTION_COMPTE;
  readonly peutDecider = this.droits.peut('parametres.utilisateurs', 'VALIDATION');

  statut: Statut = 'A_TRAITER';
  cas: RapprochementCompteDto[] = [];
  chargement = false;
  erreur: string | null = null;

  /** Cas ouvert dans le panneau de décision. */
  courant: RapprochementCompteDto | null = null;
  decision: { action: Action; employeId: string; dateExpiration: string; motif: string } = this.decisionVide();
  fichesSansCompte: ReferenceDto[] = [];
  envoi = false;
  erreurDecision: string | null = null;

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.api.listerRapprochementsComptes({ statut: this.statut }).subscribe({
      next: c => { this.cas = c; this.chargement = false; },
      error: (e: HttpErrorResponse) => {
        this.erreur = messageErreurServeur(e, 'Chargement des comptes à rapprocher impossible.');
        this.chargement = false;
      },
    });
  }

  changerStatut(s: Statut): void {
    this.statut = s;
    this.courant = null;
    this.charger();
  }

  motif(c: RapprochementCompteDto): string {
    return c.motif ? LIBELLES_MOTIF_COMPTE[c.motif] ?? c.motif : '—';
  }

  nom(c: RapprochementCompteDto): string {
    return [c.prenom, c.nom].filter(Boolean).join(' ') || '—';
  }

  ouvrir(c: RapprochementCompteDto): void {
    this.courant = c;
    this.decision = this.decisionVide();
    const libre = (c.candidats ?? []).find(f => !f.dejaLiee);
    if (libre?.id) this.decision.employeId = libre.id;
    this.erreurDecision = null;
    this.comptesApi.fichesSansCompte().subscribe({
      next: f => (this.fichesSansCompte = f),
      error: () => (this.fichesSansCompte = []),
    });
  }

  fermer(): void {
    this.courant = null;
  }

  /** Fiches sans compte qui ne figurent pas déjà parmi les candidates du cas. */
  autresFiches(): ReferenceDto[] {
    const candidats = new Set((this.courant?.candidats ?? []).map(f => f.id));
    return this.fichesSansCompte.filter(f => !candidats.has(f.id));
  }

  decisionValide(): boolean {
    const d = this.decision;
    if (d.motif.trim().length < this.MOTIF_MIN) return false;
    if (d.action === 'LIER') return !!d.employeId;
    if (d.action === 'EXTERNE') return !!d.dateExpiration;
    return true;
  }

  decider(): void {
    const c = this.courant;
    if (!c?.id || !this.decisionValide()) return;
    const d = this.decision;
    this.envoi = true;
    this.erreurDecision = null;
    this.api.deciderRapprochementCompte({
      id: c.id,
      body: {
        action: d.action,
        employeId: d.action === 'LIER' ? d.employeId : undefined,
        dateExpiration: d.action === 'EXTERNE' ? d.dateExpiration : undefined,
        motif: d.motif.trim(),
        version: c.version,
      },
    }).subscribe({
      next: () => {
        this.envoi = false;
        this.toastr.success('Décision enregistrée.');
        this.courant = null;
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreurDecision = messageErreurServeur(e, 'Décision refusée par le serveur.');
      },
    });
  }

  private decisionVide() {
    return { action: 'LIER' as Action, employeId: '', dateExpiration: '', motif: '' };
  }

  libelleAction(action: string | undefined): string {
    return action ? (LIBELLES_ACTION_COMPTE as Record<string, string>)[action] ?? action : '—';
  }
}
