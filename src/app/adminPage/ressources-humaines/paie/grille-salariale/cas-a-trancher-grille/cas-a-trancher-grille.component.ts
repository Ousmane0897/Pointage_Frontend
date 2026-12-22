import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';

import { PaieService } from '../../../../../api/services/paie.service';
import { RapprochementGrilleDto } from '../../../../../api/models/rapprochement-grille-dto';
import { DecisionRapprochementGrilleRequest } from '../../../../../api/models/decision-rapprochement-grille-request';
import { DroitsService } from '../../../../../services/droits.service';

type Statut = 'A_TRAITER' | 'TRAITE';
export type ActionGrille = DecisionRapprochementGrilleRequest['action'];

export const MOTIF_DECISION_MIN = 10;

export const LIBELLES_CHAMP_PAIE: Record<string, string> = {
  numeroIpres: 'N° IPRES',
  numeroCss: 'N° CSS',
  rib: 'RIB',
  banque: 'Banque',
};

export const LIBELLES_ACTION_GRILLE: Record<ActionGrille, string> = {
  EMPLOYEUR: 'Numéro de l’employeur (paramètres de l’entreprise)',
  EMPLOYE: 'Recopier sur la fiche de l’employé rattaché',
  IGNORER: 'Ignorer (la valeur reste seulement dans l’archive)',
};

/**
 * Paie › Champs de paie des grilles à trancher (lot 1 / 1f) : n° IPRES/CSS, RIB et banque que les
 * anciennes grilles portaient. **Rien n'est déplacé sans décision.** Les actions offertes sont celles
 * que le serveur rend (`actionsPermises`) : IPRES/CSS → employeur ou ignorer ; RIB/banque → employé
 * seulement si un seul employé actif est rattaché (409 `PLUSIEURS_EMPLOYES` / `AUCUN_EMPLOYE`),
 * jamais en remplaçant une valeur présente (409 `CONFLIT_CHAMP`). Lecture `rh.grilleSalariale`,
 * décision VALIDATION ; les valeurs sont masquées sans le droit SALAIRES.
 */
@Component({
  selector: 'app-cas-a-trancher-grille',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './cas-a-trancher-grille.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasATrancherGrilleComponent implements OnInit {

  private readonly api = inject(PaieService);
  private readonly toastr = inject(ToastrService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly MOTIF_MIN = MOTIF_DECISION_MIN;
  readonly peutDecider = inject(DroitsService).peut('rh.grilleSalariale', 'VALIDATION');

  statut: Statut = 'A_TRAITER';
  cas: RapprochementGrilleDto[] = [];
  chargement = false;
  erreur: string | null = null;

  courant: RapprochementGrilleDto | null = null;
  decision: { action: ActionGrille | ''; motif: string } = { action: '', motif: '' };
  envoi = false;
  erreurDecision: string | null = null;

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.api.listerRapprochementsGrille({ statut: this.statut }).subscribe({
      next: c => {
        this.cas = c;
        this.chargement = false;
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = e.error?.message ?? 'Chargement des cas impossible.';
        this.chargement = false;
        this.cdr.markForCheck();
      },
    });
  }

  basculerTraites(): void {
    this.statut = this.statut === 'TRAITE' ? 'A_TRAITER' : 'TRAITE';
    this.courant = null;
    this.charger();
  }

  champ(c: RapprochementGrilleDto): string {
    return c.champ ? LIBELLES_CHAMP_PAIE[c.champ] ?? c.champ : '—';
  }

  /** Valeur masquée par le serveur (sans SALAIRES) : nulle et listée dans `_masques`. */
  valeur(c: RapprochementGrilleDto): string {
    const masques = (c as { _masques?: string[] })._masques ?? [];
    if (masques.includes('valeur')) return '— masqué —';
    return c.valeur ?? '—';
  }

  employes(c: RapprochementGrilleDto): string {
    const e = c.employes ?? [];
    if (!e.length) return 'Aucun employé actif rattaché';
    return e.map(x => `${x.matricule ?? ''} ${x.prenom ?? ''} ${x.nom ?? ''}`.trim()).join(', ');
  }

  actions(c: RapprochementGrilleDto): ActionGrille[] {
    return (c.actionsPermises ?? []).filter((a): a is ActionGrille => a in LIBELLES_ACTION_GRILLE);
  }

  libelleAction(a: string | undefined): string {
    return a ? (LIBELLES_ACTION_GRILLE as Record<string, string>)[a] ?? a : '—';
  }

  ouvrir(c: RapprochementGrilleDto): void {
    this.courant = c;
    this.decision = { action: this.actions(c)[0] ?? '', motif: '' };
    this.erreurDecision = null;
  }

  fermer(): void {
    this.courant = null;
  }

  decisionValide(): boolean {
    return !!this.decision.action && this.decision.motif.trim().length >= this.MOTIF_MIN;
  }

  decider(): void {
    const c = this.courant;
    if (!c?.id || !this.decisionValide()) return;
    this.envoi = true;
    this.erreurDecision = null;
    this.api.deciderRapprochementGrille({
      id: c.id,
      body: { action: this.decision.action as ActionGrille, motif: this.decision.motif.trim(), version: c.version },
    }).subscribe({
      next: () => {
        this.envoi = false;
        this.toastr.success('Décision enregistrée et appliquée.');
        this.courant = null;
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreurDecision = e.error?.message ?? 'Décision refusée par le serveur.';
        this.cdr.markForCheck();
      },
    });
  }
}
