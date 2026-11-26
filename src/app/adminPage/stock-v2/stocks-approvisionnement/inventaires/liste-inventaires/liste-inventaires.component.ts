import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize, takeUntil } from 'rxjs/operators';

import { StockV2InventaireService } from '../../../../../services/stock-v2-inventaire.service';
import { LoginService } from '../../../../../services/login.service';
import { ROLE_SUPERADMIN } from '../../../../../constants/roles.constants';
import {
  AnnulationPieceDialogComponent,
  AnnulationPieceDialogResult,
} from '../../../shared/dialogs/annulation-piece-dialog.component';
import {
  Inventaire,
  FiltreInventaire,
  StatutInventaire,
} from '../../../../../models/stock-v2-inventaire.model';
import { ConfirmDialogComponent } from '../../../../confirm-dialog/confirm-dialog.component';
import {
  LIBELLES_STATUT_INVENTAIRE,
  COULEURS_STATUT_INVENTAIRE,
  STATUTS_FILTRE_INVENTAIRE,
  PARAMETRES_STOCK,
} from '../../../../../constants/stock.constants';

@Component({
  selector: 'app-liste-inventaires',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule],
  templateUrl: './liste-inventaires.component.html',
  styleUrl: './liste-inventaires.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListeInventairesComponent implements OnInit, OnDestroy {

  inventaires: Inventaire[] = [];
  loading = false;

  page = 0;
  size = PARAMETRES_STOCK.pageSize;
  totalElements = 0;
  totalPages = 0;

  qControl = new FormControl<string>('', { nonNullable: true });
  filtreStatut = new FormControl<StatutInventaire | ''>('', { nonNullable: true });

  readonly LIBELLES_STATUT_INVENTAIRE = LIBELLES_STATUT_INVENTAIRE;
  readonly COULEURS_STATUT_INVENTAIRE = COULEURS_STATUT_INVENTAIRE;
  readonly STATUTS = STATUTS_FILTRE_INVENTAIRE;

  /**
   * Seul le super-administrateur annule un inventaire clôturé. Mémorisé (et non exposé en
   * getter) : le composant est en OnPush, un getter relirait le JWT à chaque cycle de rendu.
   */
  readonly estSuperAdmin: boolean;

  private destroy$ = new Subject<void>();

  constructor(
    private service: StockV2InventaireService,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private cdr: ChangeDetectorRef,
    loginService: LoginService,
  ) {
    this.estSuperAdmin = loginService.getUserRole() === ROLE_SUPERADMIN;
  }

  ngOnInit(): void {
    this.qControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => { this.page = 0; this.charger(); });
    this.charger();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  charger(): void {
    this.loading = true;
    const filtres: FiltreInventaire = {
      q: this.qControl.value?.trim() || undefined,
      statut: this.filtreStatut.value || undefined,
    };
    this.service.lister(this.page, this.size, filtres)
      .pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); }), takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.inventaires = res.content;
          this.totalElements = res.totalElements;
          this.totalPages = Math.max(1, Math.ceil(res.totalElements / this.size));
          this.cdr.markForCheck();
        },
        error: () => this.toastr.error('Impossible de charger les inventaires.'),
      });
  }

  appliquerFiltres(): void { this.page = 0; this.charger(); }

  pagePrecedente(): void { if (this.page > 0) { this.page--; this.charger(); } }
  pageSuivante(): void { if (this.page < this.totalPages - 1) { this.page++; this.charger(); } }

  /** Abandon d'un brouillon : l'inventaire est conservé au statut ABANDONNE, sans numéro. */
  abandonner(inv: Inventaire): void {
    this.dialog.open(ConfirmDialogComponent, {
      width: '420px',
      data: {
        message: `Abandonner l'inventaire « ${inv.libelle} » ?\nIl restera consultable au statut « Abandonné » et ne pourra plus être modifié.`,
        confirmLabel: 'Abandonner',
        confirmColor: 'warn',
      },
    }).afterClosed().pipe(takeUntil(this.destroy$)).subscribe(ok => {
      if (!ok || !inv.id) return;
      this.service.abandonner(inv.id).pipe(takeUntil(this.destroy$)).subscribe({
        next: () => { this.toastr.success('Inventaire abandonné.'); this.charger(); },
        error: err => this.toastr.error(err?.error?.message ?? 'Abandon impossible.'),
      });
    });
  }

  /** Annuler un inventaire clôturé : super-admin seul (le serveur refuse les autres, 403). */
  peutAnnuler(inv: Inventaire): boolean {
    return this.estSuperAdmin && inv.statut === 'CLOTURE';
  }

  /**
   * Annulation d'un inventaire clôturé — SUPERADMIN seul, motif obligatoire. Le serveur passe les
   * ajustements inverses dans la même opération ; l'inventaire reste consultable (ANNULE).
   */
  annuler(inv: Inventaire): void {
    if (!inv.id || !this.peutAnnuler(inv)) return;
    this.dialog.open<AnnulationPieceDialogComponent, unknown, AnnulationPieceDialogResult | null>(
      AnnulationPieceDialogComponent, {
        width: '480px',
        data: {
          titre: `Annuler l'inventaire « ${inv.libelle} »`,
          reference: inv.libelleNumero ?? inv.reference,
          effetStock: 'Des ajustements inverses sont passés : le stock revient à sa valeur d’avant inventaire.',
        },
      }).afterClosed().pipe(takeUntil(this.destroy$)).subscribe(res => {
        if (!res) return;
        this.service.annuler(inv.id!, res.motif)
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: () => { this.toastr.success('Inventaire annulé et stock rétabli.'); this.charger(); },
            error: err => {
              if (err?.status === 403) this.toastr.error('Action non autorisée pour votre profil.');
              else this.toastr.error(err?.error?.message ?? 'Annulation impossible.');
            },
          });
      });
  }

  trackById(_: number, i: Inventaire): string {
    return i.id ?? i.libelle;
  }
}
