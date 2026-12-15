import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { StockService } from '../../../../api/services/stock.service';
import { ReferentielsService } from '../../../../api/services/referentiels.service';
import { MagasinDto } from '../../../../api/models/magasin-dto';
import { SiteReferenceDto } from '../../../../api/models/site-reference-dto';
import { ParametresService } from '../../../../services/parametres.service';
import { DroitsService } from '../../../../services/droits.service';
import {
  DesactivationDialogComponent,
  DesactivationDialogResult,
  messageRefusDesactivation,
} from '../../../../shared/desactivation-dialog/desactivation-dialog.component';

export const LISTE_TYPES_MAGASIN = 'stock.typesMagasin';
export const TYPE_DEPORTE = 'DEPORTE';

/** Types de départ (liste `stock.typesMagasin`), en repli si la liste ne peut être lue. */
export const TYPES_MAGASIN_REPLI: { code: string; libelle: string }[] = [
  { code: 'CENTRAL', libelle: 'Magasin central' },
  { code: 'ATELIER', libelle: 'Atelier de production' },
  { code: 'DEPORTE', libelle: 'Stock déporté sur site' },
];

/** Formulaire d'un magasin (création ou modification ; le code ne change plus après création). */
interface Saisie {
  id?: string;
  code: string;
  libelle: string;
  type: string;
  siteId: string;
  remarque: string;
}

/**
 * Stock › Magasins (lot 1 / 1e, D8) : référentiel des lieux de stockage. Un magasin déporté est
 * sur un site client (et lui seul porte un site) ; un code est unique (409) ; pas de suppression,
 * une désactivation motivée. Les soldes restent tenus par site jusqu'au lot 3.
 * Lecture `stock.catalogue` ; écriture SAISIE (le serveur reste seul juge).
 */
@Component({
  selector: 'app-magasins',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './magasins.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MagasinsComponent implements OnInit {

  private readonly stock = inject(StockService);
  private readonly referentiels = inject(ReferentielsService);
  private readonly parametres = inject(ParametresService);
  private readonly droits = inject(DroitsService);
  private readonly dialog = inject(MatDialog);
  private readonly toastr = inject(ToastrService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly TYPE_DEPORTE = TYPE_DEPORTE;
  readonly peutSaisir = this.droits.peut('stock.catalogue', 'SAISIE');

  magasins: MagasinDto[] = [];
  types: { code: string; libelle: string }[] = TYPES_MAGASIN_REPLI;
  sites: SiteReferenceDto[] = [];
  voirInactifs = false;
  chargement = false;
  erreur: string | null = null;

  saisie: Saisie | null = null;
  envoi = false;
  erreurSaisie: string | null = null;

  ngOnInit(): void {
    this.parametres.liste(LISTE_TYPES_MAGASIN).pipe(
      map(l => (l.elements ?? [])
        .filter(e => e.statut !== 'CLOTURE' && e.statut !== 'A_VENIR')
        .sort((a, b) => a.ordre - b.ordre)
        .map(e => ({ code: e.code, libelle: e.libelle }))),
      catchError(() => of([])),
    ).subscribe(t => {
      if (t.length > 0) this.types = t;
      this.cdr.markForCheck();
    });
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.stock.listerMagasins(this.voirInactifs ? {} : { actif: true }).subscribe({
      next: m => {
        this.magasins = m;
        this.chargement = false;
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = e.error?.message ?? 'Chargement des magasins impossible.';
        this.chargement = false;
        this.cdr.markForCheck();
      },
    });
  }

  basculerInactifs(): void {
    this.voirInactifs = !this.voirInactifs;
    this.charger();
  }

  libelleType(code: string | undefined): string {
    return this.types.find(t => t.code === code)?.libelle ?? code ?? '—';
  }

  nouveau(): void {
    this.ouvrir({ code: '', libelle: '', type: this.types[0]?.code ?? 'CENTRAL', siteId: '', remarque: '' });
  }

  modifier(m: MagasinDto): void {
    this.ouvrir({
      id: m.id, code: m.code ?? '', libelle: m.libelle ?? '', type: m.type ?? '',
      siteId: m.siteId ?? '', remarque: m.remarque ?? '',
    });
  }

  private ouvrir(s: Saisie): void {
    this.saisie = s;
    this.erreurSaisie = null;
    if (this.sites.length === 0) {
      this.referentiels.rechercherSitesReferentiel({ actif: true, size: 200 }).subscribe({
        next: p => {
          this.sites = p.content ?? [];
          this.cdr.markForCheck();
        },
        error: () => (this.sites = []),
      });
    }
  }

  fermer(): void {
    this.saisie = null;
  }

  /** Changement de type : seul un magasin déporté garde son site. */
  typeChange(): void {
    if (this.saisie && this.saisie.type !== TYPE_DEPORTE) this.saisie.siteId = '';
  }

  saisieValide(): boolean {
    const s = this.saisie;
    if (!s || !s.code.trim() || !s.libelle.trim() || !s.type) return false;
    return s.type !== TYPE_DEPORTE || !!s.siteId;
  }

  enregistrer(): void {
    const s = this.saisie;
    if (!s || !this.saisieValide()) return;
    const body: MagasinDto = {
      code: s.code.trim(),
      libelle: s.libelle.trim(),
      type: s.type,
      siteId: s.type === TYPE_DEPORTE ? s.siteId : undefined,
      remarque: s.remarque.trim() || undefined,
    };
    this.envoi = true;
    this.erreurSaisie = null;
    const requete = s.id ? this.stock.modifierMagasin({ id: s.id, body }) : this.stock.creerMagasin({ body });
    requete.subscribe({
      next: () => {
        this.envoi = false;
        this.toastr.success(s.id ? 'Magasin modifié.' : 'Magasin créé.');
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

  desactiver(m: MagasinDto): void {
    if (!m.id) return;
    const id = m.id;
    this.dialog
      .open<DesactivationDialogComponent, unknown, DesactivationDialogResult | null>(DesactivationDialogComponent, {
        width: '480px',
        data: {
          titre: 'Désactiver le magasin',
          libelle: `${m.code} — ${m.libelle}`,
          consequences: ["Il n'est plus proposé dans les sélections ; son historique est conservé."],
        },
      })
      .afterClosed()
      .subscribe(res => {
        if (!res) return;
        this.stock.desactiverMagasin({ id, body: { motif: res.motif } }).subscribe({
          next: () => {
            this.toastr.success('Magasin désactivé.');
            this.charger();
          },
          error: err => this.toastr.error(messageRefusDesactivation(err, 'Désactivation impossible.')),
        });
      });
  }

  reactiver(m: MagasinDto): void {
    if (!m.id) return;
    this.stock.reactiverMagasin({ id: m.id }).subscribe({
      next: () => {
        this.toastr.success('Magasin réactivé.');
        this.charger();
      },
      error: err => this.toastr.error(messageRefusDesactivation(err, 'Réactivation impossible.')),
    });
  }
}
