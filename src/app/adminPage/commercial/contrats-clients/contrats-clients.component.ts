import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Observable, Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, takeUntil } from 'rxjs/operators';

import { CommercialService } from '../../../api/services/commercial.service';
import { ReferentielsService } from '../../../api/services/referentiels.service';
import { ContratClientDto } from '../../../api/models/contrat-client-dto';
import { SiteReferenceDto } from '../../../api/models/site-reference-dto';
import { DroitsService } from '../../../services/droits.service';
import { SelecteurTiersComponent } from '../../../shared/selecteur-tiers/selecteur-tiers.component';
import {
  DesactivationDialogComponent,
  DesactivationDialogResult,
  messageRefusDesactivation,
} from '../../../shared/desactivation-dialog/desactivation-dialog.component';

type StatutContrat = NonNullable<ContratClientDto['statut']>;

export const STATUTS_CONTRAT: { code: StatutContrat; libelle: string; classe: string }[] = [
  { code: 'BROUILLON', libelle: 'Brouillon', classe: 'bg-slate-100 text-slate-700' },
  { code: 'EN_COURS', libelle: 'En cours', classe: 'bg-emerald-50 text-emerald-700' },
  { code: 'TERMINE', libelle: 'Terminé', classe: 'bg-sky-50 text-sky-700' },
  { code: 'ANNULE', libelle: 'Annulé', classe: 'bg-red-50 text-red-700' },
  { code: 'ABANDONNE', libelle: 'Abandonné', classe: 'bg-slate-100 text-slate-500' },
];

const TAILLE_PAGE = 50;

/** Ligne de site du formulaire. */
interface LigneSite {
  siteId: string;
  effectifPrevu: number | null;
}

/** Formulaire d'un contrat en brouillon. */
interface Saisie {
  id?: string;
  version?: number;
  clientId: string | null;
  sites: LigneSite[];
  prestations: string;
  montantMensuelHt: number | null;
  dateDebut: string;
  dureeMois: number | null;
  reconductionTacite: boolean;
  preavisJours: number | null;
  clauseRevision: string;
  delaiPaiementJours: number | null;
  penaliteRetard: string;
  volumeHeuresMensuel: number | null;
}

/** Contrat lu avec la liste des champs masqués par le serveur (`_masques`). */
type ContratLu = ContratClientDto & { _masques?: string[] };

/**
 * Commercial › Contrats clients (lot 1 / 1f) : pièce `CTR`. Brouillon modifiable (SAISIE), numéro
 * `CTR-AAAA-NNNN` attribué à la validation (VALIDATION), fin et annulation motivées (VALIDATION),
 * abandon d'un brouillon. Client et sites désignés par leur id ; un site d'un autre client est refusé
 * par le serveur. Le montant mensuel HT est sous `CA_SITES` : masqué et non envoyé sans ce droit.
 */
@Component({
  selector: 'app-contrats-clients',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, SelecteurTiersComponent],
  templateUrl: './contrats-clients.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContratsClientsComponent implements OnInit, OnDestroy {

  private readonly commercial = inject(CommercialService);
  private readonly referentiels = inject(ReferentielsService);
  private readonly droits = inject(DroitsService);
  private readonly dialog = inject(MatDialog);
  private readonly toastr = inject(ToastrService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly STATUTS = STATUTS_CONTRAT;
  readonly peutSaisir = this.droits.peut('commercial.contrats', 'SAISIE');
  readonly peutValider = this.droits.peut('commercial.contrats', 'VALIDATION');
  readonly voitMontant = this.droits.sensible('CA_SITES');

  contrats: ContratLu[] = [];
  total = 0;
  page = 0;
  q = '';
  statut: StatutContrat | '' = '';
  chargement = false;
  erreur: string | null = null;

  /** Tous les sites actifs du référentiel (filtrés ensuite par client). */
  sites: SiteReferenceDto[] = [];

  /** Contrat ouvert (lecture) ; `saisie` non nulle quand il est modifiable. */
  courant: ContratLu | null = null;
  saisie: Saisie | null = null;
  envoi = false;
  erreurSaisie: string | null = null;

  private readonly recherche$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  get pages(): number {
    return Math.max(1, Math.ceil(this.total / TAILLE_PAGE));
  }

  ngOnInit(): void {
    this.recherche$.pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$)).subscribe(() => {
      this.page = 0;
      this.charger();
    });
    this.charger();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  rechercher(q: string): void {
    this.q = q;
    this.recherche$.next(q);
  }

  filtrer(): void {
    this.page = 0;
    this.charger();
  }

  allerPage(p: number): void {
    if (p < 0 || p >= this.pages) return;
    this.page = p;
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.commercial.listerContratsClients({
      q: this.q.trim() || undefined, statut: this.statut || undefined, page: this.page, size: TAILLE_PAGE,
    }).subscribe({
      next: p => {
        this.contrats = p.content ?? [];
        this.total = p.totalElements ?? this.contrats.length;
        this.chargement = false;
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = e.error?.message ?? 'Chargement des contrats impossible.';
        this.chargement = false;
        this.cdr.markForCheck();
      },
    });
  }

  statutInfo(s: string | undefined): { libelle: string; classe: string } {
    return STATUTS_CONTRAT.find(x => x.code === s) ?? { libelle: s ?? '—', classe: 'bg-slate-100 text-slate-600' };
  }

  montantMasque(c: ContratLu): boolean {
    return (c._masques ?? []).includes('montantMensuelHt');
  }

  // ─── Fiche ──────────────────────────────────────────────────────────────

  nouveau(): void {
    this.courant = null;
    this.chargerSites();
    this.saisie = {
      clientId: null, sites: [], prestations: '', montantMensuelHt: null, dateDebut: '', dureeMois: null,
      reconductionTacite: false, preavisJours: null, clauseRevision: '', delaiPaiementJours: null,
      penaliteRetard: '', volumeHeuresMensuel: null,
    };
    this.erreurSaisie = null;
  }

  ouvrir(c: ContratLu): void {
    if (!c.id) return;
    this.commercial.lireContratClient({ id: c.id }).subscribe({
      next: lu => this.afficher(lu as ContratLu),
      error: (e: HttpErrorResponse) => this.toastr.error(e.error?.message ?? 'Lecture du contrat impossible.'),
    });
  }

  private afficher(c: ContratLu): void {
    this.courant = c;
    this.erreurSaisie = null;
    if (c.statut === 'BROUILLON' && this.peutSaisir) {
      this.chargerSites();
      this.saisie = {
        id: c.id, version: c.version, clientId: c.clientId ?? null,
        sites: (c.sites ?? []).map(s => ({ siteId: s.siteId ?? '', effectifPrevu: s.effectifPrevu ?? null })),
        prestations: c.prestations ?? '', montantMensuelHt: c.montantMensuelHt ?? null,
        dateDebut: c.dateDebut ?? '', dureeMois: c.dureeMois ?? null, reconductionTacite: !!c.reconductionTacite,
        preavisJours: c.preavisJours ?? null, clauseRevision: c.clauseRevision ?? '',
        delaiPaiementJours: c.delaiPaiementJours ?? null, penaliteRetard: c.penaliteRetard ?? '',
        volumeHeuresMensuel: c.volumeHeuresMensuel ?? null,
      };
    } else {
      this.saisie = null;
    }
    this.cdr.markForCheck();
  }

  fermer(): void {
    this.courant = null;
    this.saisie = null;
  }

  private chargerSites(): void {
    if (this.sites.length > 0) return;
    this.referentiels.rechercherSitesReferentiel({ actif: true, size: 200 }).subscribe({
      next: p => {
        this.sites = p.content ?? [];
        this.cdr.markForCheck();
      },
      error: () => (this.sites = []),
    });
  }

  /** Sites proposés : ceux du client choisi, et ceux qui n'ont pas encore de client. */
  sitesProposes(): SiteReferenceDto[] {
    const clientId = this.saisie?.clientId;
    if (!clientId) return [];
    return this.sites.filter(s => !s.clientId || s.clientId === clientId);
  }

  libelleSite(id: string): string {
    const s = this.sites.find(x => x.id === id);
    return s ? `${s.code} — ${s.nom}` : id;
  }

  clientChange(): void {
    const proposes = new Set(this.sitesProposes().map(s => s.id));
    if (this.saisie) this.saisie.sites = this.saisie.sites.filter(l => !l.siteId || proposes.has(l.siteId));
  }

  ajouterSite(): void {
    this.saisie?.sites.push({ siteId: '', effectifPrevu: null });
  }

  retirerSite(i: number): void {
    this.saisie?.sites.splice(i, 1);
  }

  saisieValide(): boolean {
    return !!this.saisie?.clientId;
  }

  /** Corps envoyé : sans le montant quand il n'est pas visible (valeur absente conservée par le serveur). */
  corps(s: Saisie): ContratClientDto {
    const n = (x: number | null) => (x === null || x === undefined || (x as unknown) === '' ? undefined : Number(x));
    const t = (x: string) => x.trim() || undefined;
    const body: ContratClientDto = {
      version: s.version,
      clientId: s.clientId ?? undefined,
      sites: s.sites.filter(l => !!l.siteId).map(l => ({ siteId: l.siteId, effectifPrevu: n(l.effectifPrevu) })),
      prestations: t(s.prestations),
      dateDebut: s.dateDebut || undefined,
      dureeMois: n(s.dureeMois),
      reconductionTacite: s.reconductionTacite,
      preavisJours: n(s.preavisJours),
      clauseRevision: t(s.clauseRevision),
      delaiPaiementJours: n(s.delaiPaiementJours),
      penaliteRetard: t(s.penaliteRetard),
      volumeHeuresMensuel: n(s.volumeHeuresMensuel),
    };
    if (this.voitMontant) body.montantMensuelHt = n(s.montantMensuelHt);
    return body;
  }

  enregistrer(): void {
    const s = this.saisie;
    if (!s || !this.saisieValide()) return;
    const body = this.corps(s);
    const requete = s.id
      ? this.commercial.modifierContratClient({ id: s.id, body })
      : this.commercial.creerContratClient({ body });
    this.envoi = true;
    this.erreurSaisie = null;
    requete.subscribe({
      next: c => {
        this.envoi = false;
        this.toastr.success(s.id ? 'Brouillon enregistré.' : 'Contrat créé en brouillon.');
        this.afficher(c as ContratLu);
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreurSaisie = e.error?.message ?? 'Enregistrement refusé par le serveur.';
        this.cdr.markForCheck();
      },
    });
  }

  // ─── Transitions ────────────────────────────────────────────────────────

  private transition(appel: Observable<ContratClientDto>, succes: string): void {
    this.envoi = true;
    this.erreurSaisie = null;
    appel.subscribe({
      next: c => {
        this.envoi = false;
        this.toastr.success(succes);
        this.afficher(c as ContratLu);
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreurSaisie = messageRefusDesactivation(e, 'Action refusée par le serveur.');
        this.cdr.markForCheck();
      },
    });
  }

  /** Valide le brouillon tel qu'il est à l'écran : enregistré d'abord, puis validé. */
  valider(): void {
    const id = this.courant?.id;
    if (!id) return;
    const s = this.saisie;
    const appel = s && this.saisieValide()
      ? this.commercial.modifierContratClient({ id, body: this.corps(s) })
        .pipe(switchMap(() => this.commercial.validerContratClient({ id })))
      : this.commercial.validerContratClient({ id });
    this.transition(appel, 'Contrat validé.');
  }

  abandonner(): void {
    const id = this.courant?.id;
    if (!id) return;
    this.transition(this.commercial.abandonnerContratClient({ id }), 'Brouillon abandonné.');
  }

  private demanderMotif(titre: string, action: string, consequences: string[]): Observable<DesactivationDialogResult | null | undefined> {
    const c = this.courant;
    return this.dialog
      .open<DesactivationDialogComponent, unknown, DesactivationDialogResult | null>(DesactivationDialogComponent, {
        width: '480px',
        data: { titre, action, libelle: `${c?.libelleNumero ?? ''} — ${c?.clientRaisonSociale ?? ''}`, consequences },
      })
      .afterClosed();
  }

  /** Fin du contrat (date de fin : aujourd'hui, posée par le serveur). */
  terminer(): void {
    const id = this.courant?.id;
    if (!id) return;
    this.demanderMotif('Terminer le contrat', 'Terminer', ["Le contrat prend fin aujourd'hui ; il reste consultable."])
      .subscribe(res => {
        if (res) this.transition(this.commercial.terminerContratClient({ id, body: { motif: res.motif } }), 'Contrat terminé.');
      });
  }

  annuler(): void {
    const id = this.courant?.id;
    if (!id) return;
    this.demanderMotif('Annuler le contrat', 'Annuler le contrat', ['Le contrat est annulé ; son numéro reste attribué.'])
      .subscribe(res => {
        if (res) this.transition(this.commercial.annulerContratClient({ id, body: { motif: res.motif } }), 'Contrat annulé.');
      });
  }
}
