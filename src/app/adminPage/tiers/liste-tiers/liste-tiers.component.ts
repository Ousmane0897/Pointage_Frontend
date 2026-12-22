import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Observable, Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, takeUntil } from 'rxjs/operators';

import { CommercialService } from '../../../api/services/commercial.service';
import { FinancesService } from '../../../api/services/finances.service';
import { ClientDto } from '../../../api/models/client-dto';
import { FournisseurDto } from '../../../api/models/fournisseur-dto';
import { ContactTiers } from '../../../api/models/contact-tiers';
import { ParametresService } from '../../../services/parametres.service';
import { DroitsService } from '../../../services/droits.service';
import {
  DesactivationDialogComponent,
  DesactivationDialogResult,
  messageRefusDesactivation,
} from '../../../shared/desactivation-dialog/desactivation-dialog.component';

export type NatureFiche = 'client' | 'fournisseur';
type StatutClient = 'PROSPECT' | 'CLIENT' | 'ANCIEN';

/** Une fiche client ou fournisseur, champs communs et propres. */
type FicheTiers = ClientDto & FournisseurDto;

export const STATUTS_CLIENT: { code: StatutClient; libelle: string }[] = [
  { code: 'PROSPECT', libelle: 'Prospect' },
  { code: 'CLIENT', libelle: 'Client' },
  { code: 'ANCIEN', libelle: 'Ancien client' },
];

export const LISTE_CONDITIONS_PAIEMENT = 'entreprise.conditionsPaiement';
export const TAILLE_PAGE = 50;

/** Formulaire d'une fiche (création ou modification ; le code est attribué par le serveur). */
interface Saisie {
  id?: string;
  version?: number;
  code?: string;
  raisonSociale: string;
  statut: StatutClient;
  ninea: string;
  registreCommerce: string;
  secteur: string;
  conditionPaiement: string;
  adresse: string;
  ville: string;
  remarque: string;
  contacts: ContactTiers[];
}

/**
 * Commercial › Clients et Finances › Fournisseurs (lot 1 / 1f, D8) : une fiche unique par tiers.
 * Code `CLI-`/`FRS-` attribué par le serveur, raison sociale et NINEA uniques (409 `DOUBLON`),
 * pas de suppression : désactivation motivée en TOUT, refusée (409 `TIERS_UTILISE`) tant que la
 * fiche est utilisée. La nature vient de la route (`data.nature`). Le serveur reste seul juge.
 */
@Component({
  selector: 'app-liste-tiers',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './liste-tiers.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListeTiersComponent implements OnInit, OnDestroy {

  private readonly commercial = inject(CommercialService);
  private readonly finances = inject(FinancesService);
  private readonly parametres = inject(ParametresService);
  private readonly droits = inject(DroitsService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly toastr = inject(ToastrService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly STATUTS = STATUTS_CLIENT;
  nature: NatureFiche = 'client';

  fiches: FicheTiers[] = [];
  total = 0;
  page = 0;
  q = '';
  statut: StatutClient | '' = '';
  voirInactifs = false;
  chargement = false;
  erreur: string | null = null;
  conditions: { code: string; libelle: string }[] = [];

  saisie: Saisie | null = null;
  envoi = false;
  erreurSaisie: string | null = null;

  private readonly recherche$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  get cle(): string {
    return this.nature === 'client' ? 'commercial.clients' : 'finances.fournisseurs';
  }

  get peutSaisir(): boolean {
    return this.droits.peut(this.cle, 'SAISIE');
  }

  get peutDesactiver(): boolean {
    return this.droits.peut(this.cle, 'TOUT');
  }

  get titre(): string {
    return this.nature === 'client' ? 'Clients' : 'Fournisseurs';
  }

  get pages(): number {
    return Math.max(1, Math.ceil(this.total / TAILLE_PAGE));
  }

  ngOnInit(): void {
    this.nature = this.route.snapshot.data['nature'] === 'fournisseur' ? 'fournisseur' : 'client';
    if (this.nature === 'fournisseur') {
      this.parametres.liste(LISTE_CONDITIONS_PAIEMENT).pipe(
        map(l => (l.elements ?? [])
          .filter(e => e.statut !== 'CLOTURE' && e.statut !== 'A_VENIR')
          .sort((a, b) => a.ordre - b.ordre)
          .map(e => ({ code: e.code, libelle: e.libelle }))),
        catchError(() => of([])),
        takeUntil(this.destroy$),
      ).subscribe(c => {
        this.conditions = c;
        this.cdr.markForCheck();
      });
    }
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
    const q = this.q.trim() || undefined;
    const actif = this.voirInactifs ? undefined : true;
    const page$: Observable<{ content?: FicheTiers[]; totalElements?: number }> = this.nature === 'client'
      ? this.commercial.listerClients({ q, actif, statut: this.statut || undefined, page: this.page, size: TAILLE_PAGE })
      : this.finances.listerFournisseurs({ q, actif, page: this.page, size: TAILLE_PAGE });
    page$.subscribe({
      next: p => {
        this.fiches = p.content ?? [];
        this.total = p.totalElements ?? this.fiches.length;
        this.chargement = false;
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = e.error?.message ?? 'Chargement impossible.';
        this.chargement = false;
        this.cdr.markForCheck();
      },
    });
  }

  basculerInactifs(): void {
    this.voirInactifs = !this.voirInactifs;
    this.filtrer();
  }

  libelleStatut(s: string | undefined): string {
    return STATUTS_CLIENT.find(x => x.code === s)?.libelle ?? '—';
  }

  libelleCondition(f: FicheTiers): string {
    if (f.conditionPaiementLibelle) return f.conditionPaiementLibelle;
    return this.conditions.find(c => c.code === f.conditionPaiement)?.libelle ?? f.conditionPaiement ?? '—';
  }

  // ─── Saisie ─────────────────────────────────────────────────────────────

  nouveau(): void {
    this.ouvrir({
      raisonSociale: '', statut: 'PROSPECT', ninea: '', registreCommerce: '', secteur: '',
      conditionPaiement: '', adresse: '', ville: '', remarque: '', contacts: [],
    });
  }

  modifier(f: FicheTiers): void {
    this.ouvrir({
      id: f.id, version: f.version, code: f.code,
      raisonSociale: f.raisonSociale ?? '', statut: f.statut ?? 'PROSPECT', ninea: f.ninea ?? '',
      registreCommerce: f.registreCommerce ?? '', secteur: f.secteur ?? '',
      conditionPaiement: f.conditionPaiement ?? '', adresse: f.adresse ?? '', ville: f.ville ?? '',
      remarque: f.remarque ?? '', contacts: (f.contacts ?? []).map(c => ({ ...c })),
    });
  }

  private ouvrir(s: Saisie): void {
    this.saisie = s;
    this.erreurSaisie = null;
  }

  fermer(): void {
    this.saisie = null;
  }

  ajouterContact(): void {
    this.saisie?.contacts.push({ nom: '', fonction: '', telephone: '', email: '' });
  }

  retirerContact(i: number): void {
    this.saisie?.contacts.splice(i, 1);
  }

  saisieValide(): boolean {
    const s = this.saisie;
    if (!s || !s.raisonSociale.trim()) return false;
    return s.contacts.every(c => !!c.nom?.trim());
  }

  /** Corps envoyé : champs vides retirés ; ni code ni état actif (le serveur les tient). */
  corps(s: Saisie): FicheTiers {
    const v = (x: string) => x.trim() || undefined;
    const contacts = s.contacts.map(c => ({
      nom: c.nom?.trim(), fonction: v(c.fonction ?? ''), telephone: v(c.telephone ?? ''), email: v(c.email ?? ''),
    }));
    const commun: FicheTiers = {
      version: s.version, raisonSociale: s.raisonSociale.trim(), ninea: v(s.ninea),
      adresse: v(s.adresse), ville: v(s.ville), remarque: v(s.remarque), contacts,
    };
    return this.nature === 'client'
      ? { ...commun, statut: s.statut, registreCommerce: v(s.registreCommerce), secteur: v(s.secteur) }
      : { ...commun, conditionPaiement: v(s.conditionPaiement) };
  }

  enregistrer(): void {
    const s = this.saisie;
    if (!s || !this.saisieValide()) return;
    const body = this.corps(s);
    let requete: Observable<FicheTiers>;
    if (this.nature === 'client') {
      requete = s.id ? this.commercial.modifierClient({ id: s.id, body }) : this.commercial.creerClient({ body });
    } else {
      requete = s.id ? this.finances.modifierFournisseur({ id: s.id, body }) : this.finances.creerFournisseur({ body });
    }
    this.envoi = true;
    this.erreurSaisie = null;
    requete.subscribe({
      next: f => {
        this.envoi = false;
        this.toastr.success(s.id ? 'Fiche modifiée.' : `Fiche ${f.code ?? ''} créée.`);
        this.saisie = null;
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreurSaisie = e.error?.message ?? 'Enregistrement refusé par le serveur.';
        this.cdr.markForCheck();
      },
    });
  }

  // ─── Désactivation ──────────────────────────────────────────────────────

  desactiver(f: FicheTiers): void {
    if (!f.id) return;
    const id = f.id;
    const consequence = this.nature === 'client'
      ? "Il n'est plus proposé dans les sites, les bons de sortie et les contrats ; son historique est conservé."
      : "Il n'est plus proposé dans les bons d'entrée, les articles et les réceptions ; son historique est conservé.";
    this.dialog
      .open<DesactivationDialogComponent, unknown, DesactivationDialogResult | null>(DesactivationDialogComponent, {
        width: '480px',
        data: {
          titre: this.nature === 'client' ? 'Désactiver le client' : 'Désactiver le fournisseur',
          libelle: `${f.code} — ${f.raisonSociale}`,
          consequences: [consequence],
        },
      })
      .afterClosed()
      .subscribe(res => {
        if (!res) return;
        const body = { motif: res.motif };
        const appel: Observable<unknown> = this.nature === 'client'
          ? this.commercial.desactiverClient({ id, body })
          : this.finances.desactiverFournisseur({ id, body });
        appel.subscribe({
          next: () => {
            this.toastr.success('Fiche désactivée.');
            this.charger();
          },
          error: err => this.toastr.error(messageRefusDesactivation(err, 'Désactivation impossible.')),
        });
      });
  }

  reactiver(f: FicheTiers): void {
    if (!f.id) return;
    const appel: Observable<unknown> = this.nature === 'client'
      ? this.commercial.reactiverClient({ id: f.id })
      : this.finances.reactiverFournisseur({ id: f.id });
    appel.subscribe({
      next: () => {
        this.toastr.success('Fiche réactivée.');
        this.charger();
      },
      error: err => this.toastr.error(messageRefusDesactivation(err, 'Réactivation impossible.')),
    });
  }
}
