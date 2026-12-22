import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';

import { CommercialService } from '../../../api/services/commercial.service';
import { FinancesService } from '../../../api/services/finances.service';
import { RapprochementTiersDto } from '../../../api/models/rapprochement-tiers-dto';
import { DecisionRapprochementTiersRequest } from '../../../api/models/decision-rapprochement-tiers-request';
import { DroitsService } from '../../../services/droits.service';
import { SelecteurTiersComponent } from '../../../shared/selecteur-tiers/selecteur-tiers.component';

type Statut = 'A_TRAITER' | 'TRAITE';
export type NatureTiers = 'client' | 'fournisseur';
export type ActionTiers = DecisionRapprochementTiersRequest['action'];

export const MOTIF_DECISION_MIN = 10;
export const TIERS_PROCHE = 'TIERS_PROCHE';
export const TIERS_AMBIGU = 'TIERS_AMBIGU';
export const FOURNISSEUR_DIVERGENT = 'FOURNISSEUR_DIVERGENT';

export const LIBELLES_MOTIF_TIERS: Record<string, string> = {
  [TIERS_PROCHE]: 'Raisons sociales proches : même tiers ? (non bloquant)',
  [TIERS_AMBIGU]: 'Texte porté par plusieurs fiches : laquelle ?',
  [FOURNISSEUR_DIVERGENT]: 'Fournisseur différent entre l’article et la matière première ou le produit phyto',
};

/** Actions permises : les règles de `RapprochementTiersService.controler`, qui reste seul juge. */
export function actionsTiers(c: RapprochementTiersDto): ActionTiers[] {
  return c.motif === TIERS_AMBIGU ? ['LIER'] : ['LIER', 'DISTINCTS'];
}

export function libelleActionTiers(c: RapprochementTiersDto | null, a: string | undefined): string {
  if (a === 'LIER') {
    return c?.motif === TIERS_PROCHE ? 'Même tiers : fusionner dans la fiche choisie'
      : c?.motif === FOURNISSEUR_DIVERGENT ? 'Relier l’article à la fiche choisie' : 'Relier à la fiche choisie';
  }
  if (a === 'DISTINCTS') {
    return c?.motif === FOURNISSEUR_DIVERGENT ? 'Garder le fournisseur actuel de l’article' : 'Tiers distincts : garder les deux fiches';
  }
  return a ?? '—';
}

/**
 * Commercial › Cas à trancher des clients et Finances › Cas à trancher des fournisseurs (lot 1 / 1f) :
 * ce que la reprise des textes client ou fournisseur n'a pas pu décider seule. Jamais de
 * rattachement deviné : chaque décision est motivée, tracée, puis appliquée par le serveur en
 * rejouant la migration (LIER sur un cas proche = fusion : documents déplacés, fiche désactivée ;
 * 409 si un contrat désigne la fiche). Lecture `commercial.clients` / `finances.fournisseurs`,
 * décision VALIDATION.
 */
@Component({
  selector: 'app-cas-a-trancher-tiers',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, SelecteurTiersComponent],
  templateUrl: './cas-a-trancher-tiers.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasATrancherTiersComponent implements OnInit {

  private readonly commercial = inject(CommercialService);
  private readonly finances = inject(FinancesService);
  private readonly droits = inject(DroitsService);
  private readonly toastr = inject(ToastrService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly nature: NatureTiers = inject(ActivatedRoute).snapshot.data['nature'] === 'fournisseur' ? 'fournisseur' : 'client';
  readonly MOTIF_MIN = MOTIF_DECISION_MIN;
  readonly peutDecider = this.droits.peut(this.nature === 'client' ? 'commercial.clients' : 'finances.fournisseurs', 'VALIDATION');
  readonly titre = this.nature === 'client' ? 'Cas à trancher des clients' : 'Cas à trancher des fournisseurs';
  readonly module = this.nature === 'client' ? 'Commercial' : 'Finances';

  statut: Statut = 'A_TRAITER';
  cas: RapprochementTiersDto[] = [];
  chargement = false;
  erreur: string | null = null;

  courant: RapprochementTiersDto | null = null;
  decision: { action: ActionTiers; cibleId: string; motif: string } = { action: 'LIER', cibleId: '', motif: '' };
  envoi = false;
  erreurDecision: string | null = null;

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    const liste$: Observable<RapprochementTiersDto[]> = this.nature === 'client'
      ? this.commercial.listerRapprochementClients({ statut: this.statut })
      : this.finances.listerRapprochementFournisseurs({ statut: this.statut });
    liste$.subscribe({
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

  motif(c: RapprochementTiersDto): string {
    return c.motif ? LIBELLES_MOTIF_TIERS[c.motif] ?? c.motif : '—';
  }

  /** Ce qui est en cause : fiche (code, raison sociale) ou document (référence, texte d'origine). */
  objet(c: RapprochementTiersDto): string {
    const o = c.objet;
    if (!o) return '';
    return [o.code, o.libelle ? `« ${o.libelle} »` : null, o.detail].filter(Boolean).join(' · ');
  }

  actions(c: RapprochementTiersDto): ActionTiers[] {
    return actionsTiers(c);
  }

  libelleAction(c: RapprochementTiersDto | null, a: string | undefined): string {
    return libelleActionTiers(c, a);
  }

  ouvrir(c: RapprochementTiersDto): void {
    this.courant = c;
    this.decision = { action: actionsTiers(c)[0], cibleId: '', motif: '' };
    this.erreurDecision = null;
  }

  fermer(): void {
    this.courant = null;
  }

  /** Pour une fusion, la fiche en cause ne peut pas être la fiche gardée. */
  candidats(c: RapprochementTiersDto): RapprochementTiersDto['candidats'] {
    return (c.candidats ?? []).filter(t => !(c.motif === TIERS_PROCHE && t.id === c.objetId));
  }

  decisionValide(): boolean {
    if (this.decision.motif.trim().length < this.MOTIF_MIN) return false;
    if (this.decision.action !== 'LIER') return true;
    return !!this.decision.cibleId && !(this.courant?.motif === TIERS_PROCHE && this.decision.cibleId === this.courant.objetId);
  }

  decider(): void {
    const c = this.courant;
    if (!c?.id || !this.decisionValide()) return;
    this.envoi = true;
    this.erreurDecision = null;
    const body: DecisionRapprochementTiersRequest = {
      action: this.decision.action,
      cibleId: this.decision.action === 'LIER' ? this.decision.cibleId : undefined,
      motif: this.decision.motif.trim(),
      version: c.version,
    };
    const decision$: Observable<RapprochementTiersDto> = this.nature === 'client'
      ? this.commercial.deciderRapprochementClient({ id: c.id, body })
      : this.finances.deciderRapprochementFournisseur({ id: c.id, body });
    decision$.subscribe({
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
