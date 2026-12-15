import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  forwardRef,
  Input,
  OnDestroy,
  OnInit,
  Output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, finalize, takeUntil } from 'rxjs/operators';

import { ReferentielsService } from '../../api/services/referentiels.service';
import { ArticleReferenceDto } from '../../api/models/article-reference-dto';
import { libelleFamille } from '../../constants/stock.constants';

/**
 * Sélecteur d'article du catalogue unique (lot 1 / 1e) — partagé par le Stock, la Production
 * Chimie (matières premières) et le Terrain (produits phyto, matériel).
 *
 * ControlValueAccessor exposant l'`id` de l'article. Lit `GET /api/referentiels/articles`
 * (articles actifs, filtrés par `familles` si l'écran n'admet que certaines familles : la règle
 * reste vérifiée par le serveur). Émet l'article choisi (`articleSelectionne`) pour que l'écran
 * affiche code, libellé et unité sans les ressaisir.
 */
@Component({
  selector: 'app-selecteur-article',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  templateUrl: './selecteur-article.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelecteurArticleComponent), multi: true },
  ],
})
export class SelecteurArticleComponent implements OnInit, OnDestroy, ControlValueAccessor {

  /** Familles admises (codes de `stock.famillesArticles`) ; vide = toutes. */
  @Input() familles: string[] = [];
  @Input() placeholder = 'Rechercher un article (code, libellé)…';
  /** Préfixe des `data-testid` (plusieurs sélecteurs sur un même écran). */
  @Input() testId = 'selecteur-article';
  @Output() articleSelectionne = new EventEmitter<ArticleReferenceDto | null>();

  readonly libelleFamille = libelleFamille;

  recherche = new FormControl<string>('', { nonNullable: true });
  articleCourant: ArticleReferenceDto | null = null;
  resultats: ArticleReferenceDto[] = [];
  afficherDropdown = false;
  chargement = false;
  disabled = false;

  private destroy$ = new Subject<void>();
  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor(private service: ReferentielsService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.recherche.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        filter(q => q !== null && q !== this.libelleCourant()),
        takeUntil(this.destroy$),
      )
      .subscribe(q => this.charger(q));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ─── ControlValueAccessor ───────────────────────────────────────────────

  writeValue(articleId: string | null): void {
    if (!articleId) {
      this.articleCourant = null;
      this.recherche.setValue('', { emitEvent: false });
      this.cdr.markForCheck();
      return;
    }
    if (this.articleCourant?.id === articleId) return;
    this.service.lireArticleReferentiel({ id: articleId }).pipe(takeUntil(this.destroy$)).subscribe({
      next: a => {
        this.articleCourant = a;
        this.recherche.setValue(this.libelleCourant(), { emitEvent: false });
        this.articleSelectionne.emit(a);
        this.cdr.markForCheck();
      },
    });
  }

  registerOnChange(fn: (value: string | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    if (isDisabled) this.recherche.disable({ emitEvent: false });
    else this.recherche.enable({ emitEvent: false });
    this.cdr.markForCheck();
  }

  // ─── Recherche ──────────────────────────────────────────────────────────

  /** À l'ouverture : les premiers articles admis, sans attendre la frappe. */
  onFocus(): void {
    if (this.disabled) return;
    if (this.resultats.length > 0) {
      this.afficherDropdown = true;
      return;
    }
    if (!this.articleCourant) this.charger('');
  }

  private charger(q: string): void {
    this.chargement = true;
    this.service.rechercherArticlesReferentiel({
      q: q?.trim() || undefined,
      famille: this.familles.length > 0 ? this.familles : undefined,
      actif: true,
      page: 0,
      size: 20,
    })
      .pipe(finalize(() => { this.chargement = false; this.cdr.markForCheck(); }), takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.resultats = res.content ?? [];
          this.afficherDropdown = true;
          this.cdr.markForCheck();
        },
      });
  }

  selectionner(a: ArticleReferenceDto): void {
    this.articleCourant = a;
    this.recherche.setValue(this.libelleCourant(), { emitEvent: false });
    this.resultats = [];
    this.afficherDropdown = false;
    this.onChange(a.id ?? null);
    this.articleSelectionne.emit(a);
    this.cdr.markForCheck();
  }

  effacer(): void {
    if (this.disabled) return;
    this.articleCourant = null;
    this.recherche.setValue('', { emitEvent: false });
    this.resultats = [];
    this.afficherDropdown = false;
    this.onChange(null);
    this.articleSelectionne.emit(null);
    this.cdr.markForCheck();
  }

  onBlur(): void {
    this.onTouched();
    setTimeout(() => {
      this.afficherDropdown = false;
      const libelle = this.libelleCourant();
      if (this.recherche.value !== libelle) this.recherche.setValue(libelle, { emitEvent: false });
      this.cdr.markForCheck();
    }, 150);
  }

  private libelleCourant(): string {
    return this.articleCourant ? `${this.articleCourant.code} — ${this.articleCourant.libelle}` : '';
  }
}
