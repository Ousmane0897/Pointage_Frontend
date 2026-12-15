import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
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

import { StockV2ProduitService } from '../../../../../services/stock-v2-produit.service';
import { StockV2CategorieService } from '../../../../../services/stock-v2-categorie.service';
import { StockV2ExportService } from '../../../../../services/stock-v2-export.service';
import { StockV2EtatStockService } from '../../../../../services/stock-v2-etat-stock.service';
import { Produit, FiltreProduit } from '../../../../../models/stock-v2-produit.model';
import { CategorieStock } from '../../../../../models/stock-v2-categorie.model';
import {
  DesactivationDialogComponent,
  DesactivationDialogResult,
  messageRefusDesactivation,
} from '../../../../../shared/desactivation-dialog/desactivation-dialog.component';
import { StockService } from '../../../../../api/services/stock.service';
import { FamillesArticlesService } from '../../../../../services/familles-articles.service';
import { ImportProduitsModalComponent } from '../import-produits-modal/import-produits-modal.component';
import { ResultatImport } from '../../../../../models/stock-v2-import.model';
import {
  couleurFamille,
  libelleFamille,
  LIBELLES_UNITE,
  PARAMETRES_STOCK,
} from '../../../../../constants/stock.constants';
import { ChampMasqueComponent } from '../../../../../shared/champ-masque/champ-masque.component';

@Component({
  selector: 'app-liste-produits',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule, ChampMasqueComponent],
  templateUrl: './liste-produits.component.html',
  styleUrl: './liste-produits.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListeProduitsComponent implements OnInit, OnDestroy {

  produits: Produit[] = [];
  loading = false;

  page = 0;
  size = PARAMETRES_STOCK.pageSize;
  totalElements = 0;
  totalPages = 0;

  qControl = new FormControl<string>('', { nonNullable: true });
  filtreFamille = new FormControl<string>('', { nonNullable: true });
  filtreCategorie = new FormControl<string>('', { nonNullable: true });
  sousSeuil = false;
  actifSeulement = true;

  categories: CategorieStock[] = [];

  // Édition inline du seuil d'alerte (reprise de l'ancien écran « État du stock »)
  editId: string | null = null;
  editSeuilControl = new FormControl<number>(0, { nonNullable: true });

  readonly couleurFamille = couleurFamille;
  readonly libelleFamille = libelleFamille;
  readonly LIBELLES_UNITE = LIBELLES_UNITE;
  readonly familles$ = inject(FamillesArticlesService).familles();
  private readonly stockApi = inject(StockService);

  private destroy$ = new Subject<void>();

  constructor(
    private produitService: StockV2ProduitService,
    private categorieService: StockV2CategorieService,
    private exportService: StockV2ExportService,
    private etatService: StockV2EtatStockService,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.qControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => { this.page = 0; this.charger(); });

    this.categorieService.listerToutes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: cats => { this.categories = cats ?? []; this.cdr.markForCheck(); },
        error: () => {
          // Filtre facultatif : sans catégories, la liste reste utilisable (filtre vide).
        },
      });

    this.charger();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  charger(): void {
    this.loading = true;
    const filtres: FiltreProduit = {
      q: this.qControl.value?.trim() || undefined,
      famille: this.filtreFamille.value || undefined,
      categorieId: this.filtreCategorie.value || undefined,
      sousSeuil: this.sousSeuil || undefined,
      actif: this.actifSeulement ? true : undefined,
    };
    this.produitService.lister(this.page, this.size, filtres)
      .pipe(
        finalize(() => { this.loading = false; this.cdr.markForCheck(); }),
        takeUntil(this.destroy$),
      )
      .subscribe({
        next: res => {
          this.produits = res.content;
          this.totalElements = res.totalElements;
          this.totalPages = Math.max(1, Math.ceil(res.totalElements / this.size));
          this.cdr.markForCheck();
        },
        error: () => this.toastr.error('Impossible de charger le catalogue produits.'),
      });
  }

  appliquerFiltres(): void {
    this.page = 0;
    this.charger();
  }

  reinitialiser(): void {
    this.qControl.setValue('', { emitEvent: false });
    this.filtreFamille.setValue('', { emitEvent: false });
    this.filtreCategorie.setValue('', { emitEvent: false });
    this.sousSeuil = false;
    this.actifSeulement = true;
    this.page = 0;
    this.charger();
  }

  toggleSousSeuil(): void { this.sousSeuil = !this.sousSeuil; this.page = 0; this.charger(); }
  toggleActif(): void { this.actifSeulement = !this.actifSeulement; this.page = 0; this.charger(); }

  pagePrecedente(): void { if (this.page > 0) { this.page--; this.charger(); } }
  pageSuivante(): void { if (this.page < this.totalPages - 1) { this.page++; this.charger(); } }

  ouvrirImport(): void {
    const ref = this.dialog.open(ImportProduitsModalComponent, {
      width: 'auto',
      maxWidth: '92vw',
      panelClass: 'import-excel-dialog-panel',
      autoFocus: false,
      disableClose: true,
    });
    ref.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((res: ResultatImport | null | undefined) => {
      if (res && res.succes > 0) { this.page = 0; this.charger(); }
    });
  }

  exporter(): void {
    if (this.produits.length === 0) {
      this.toastr.info('Aucun produit à exporter sur cette page.');
      return;
    }
    this.exportService.exporterProduits(this.produits);
  }

  /**
   * Un article ne se supprime plus (1e) : il se désactive avec un motif. Refus 409
   * `ARTICLE_UTILISE` tant qu'il a du stock ou une extension active (MP, phyto, matériel).
   */
  desactiver(p: Produit): void {
    this.dialog.open<DesactivationDialogComponent, unknown, DesactivationDialogResult | null>(
      DesactivationDialogComponent, {
        width: '480px',
        data: {
          titre: "Désactiver l'article",
          libelle: `${p.code} — ${p.libelle}`,
          consequences: ["L'article n'est plus proposé dans les bons, les matières premières, le phyto ni le parc."],
        },
      },
    ).afterClosed().pipe(takeUntil(this.destroy$)).subscribe(res => {
      if (!res || !p.id) return;
      this.stockApi.desactiverArticle({ id: p.id, body: { motif: res.motif } })
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: () => { this.toastr.success('Article désactivé.'); this.charger(); },
          error: err => this.toastr.error(messageRefusDesactivation(err)),
        });
    });
  }

  reactiver(p: Produit): void {
    if (!p.id) return;
    this.stockApi.reactiverArticle({ id: p.id }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => { this.toastr.success('Article réactivé.'); this.charger(); },
      error: err => this.toastr.error(messageRefusDesactivation(err, 'Réactivation impossible.')),
    });
  }

  // ─── Édition inline du seuil d'alerte ────────────────────────────────────

  demarrerEdition(p: Produit): void {
    this.editId = p.id ?? null;
    this.editSeuilControl.setValue(p.seuilAlerte ?? 0);
    this.cdr.markForCheck();
  }

  annulerEdition(): void {
    this.editId = null;
    this.cdr.markForCheck();
  }

  /** `siteId` omis ⇒ seuil global du produit, celui affiché dans cette table. */
  enregistrerSeuil(p: Produit): void {
    const seuil = Number(this.editSeuilControl.value);
    if (!p.id) return;
    if (isNaN(seuil) || seuil < 0) {
      this.toastr.warning('Le seuil doit être positif.');
      return;
    }
    this.etatService.majSeuil({ produitId: p.id, seuilAlerte: seuil })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: maj => {
          p.seuilAlerte = maj?.seuilAlerte ?? seuil;
          this.editId = null;
          this.toastr.success('Seuil mis à jour.');
          this.cdr.markForCheck();
        },
        error: () => this.toastr.error('Mise à jour du seuil impossible.'),
      });
  }

  estSousSeuil(p: Produit): boolean {
    return (p.quantiteTotale ?? 0) <= p.seuilAlerte;
  }

  trackById(_: number, p: Produit): string {
    return p.id ?? p.code;
  }
}
