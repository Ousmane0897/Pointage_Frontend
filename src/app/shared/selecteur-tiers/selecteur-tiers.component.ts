import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  forwardRef,
  HostBinding,
  inject,
  Input,
  OnDestroy,
  OnInit,
  Output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { Observable, Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, finalize, map, takeUntil } from 'rxjs/operators';

import { ReferentielsService } from '../../api/services/referentiels.service';

/** Ce que le sélecteur affiche d'une fiche client ou fournisseur. */
export interface TiersReference {
  id?: string;
  code?: string;
  raisonSociale?: string;
  ville?: string;
  ninea?: string;
  actif?: boolean;
}

export type NatureTiers = 'client' | 'fournisseur';

/**
 * Sélecteur d'un client ou d'un fournisseur (lot 1 / 1f, D8) : les autres modules désignent un
 * tiers **par son identifiant**, jamais par un texte saisi (le serveur ignore le texte et recopie la
 * raison sociale depuis la fiche).
 *
 * ControlValueAccessor exposant l'`id` de la fiche. Recherche serveur dans
 * `GET /api/referentiels/clients` ou `/fournisseurs` (fiches actives, 20 premières) ; émet la fiche
 * choisie (`tiersSelectionne`) pour que l'écran affiche code et raison sociale.
 */
@Component({
  selector: 'app-selecteur-tiers',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  templateUrl: './selecteur-tiers.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelecteurTiersComponent), multi: true },
  ],
})
export class SelecteurTiersComponent implements OnInit, OnDestroy, ControlValueAccessor {

  private readonly service = inject(ReferentielsService);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input() nature: NatureTiers = 'client';
  @Input() placeholder = '';
  /**
   * `data-testid` de l'élément (défaut : `selecteur-client` ou `selecteur-fournisseur`) ; à l'intérieur,
   * mêmes repères que les autres sélecteurs (`selecteur-recherche`, `selecteur-option`).
   */
  @Input() testId = '';
  @Output() tiersSelectionne = new EventEmitter<TiersReference | null>();

  recherche = new FormControl<string>('', { nonNullable: true });
  tiersCourant: TiersReference | null = null;
  resultats: TiersReference[] = [];
  afficherDropdown = false;
  chargement = false;
  disabled = false;

  private destroy$ = new Subject<void>();
  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  @HostBinding('attr.data-testid')
  get prefixe(): string {
    return this.testId || `selecteur-${this.nature}`;
  }

  get texteAide(): string {
    if (this.placeholder) return this.placeholder;
    return this.nature === 'client'
      ? 'Rechercher un client (code, raison sociale, NINEA)…'
      : 'Rechercher un fournisseur (code, raison sociale, NINEA)…';
  }

  get messageVide(): string {
    return this.nature === 'client' ? 'Aucun client actif ne correspond.' : 'Aucun fournisseur actif ne correspond.';
  }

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

  writeValue(id: string | null): void {
    if (!id) {
      this.tiersCourant = null;
      this.recherche.setValue('', { emitEvent: false });
      this.cdr.markForCheck();
      return;
    }
    if (this.tiersCourant?.id === id) return;
    this.lire(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: t => {
        this.tiersCourant = t;
        this.recherche.setValue(this.libelleCourant(), { emitEvent: false });
        this.tiersSelectionne.emit(t);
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

  onFocus(): void {
    if (this.disabled) return;
    if (this.resultats.length > 0) {
      this.afficherDropdown = true;
      return;
    }
    if (!this.tiersCourant) this.charger('');
  }

  private lire(id: string): Observable<TiersReference> {
    return this.nature === 'client'
      ? this.service.lireClientReferentiel({ id })
      : this.service.lireFournisseurReferentiel({ id });
  }

  private rechercher(q: string | undefined): Observable<TiersReference[]> {
    const params = { q, actif: true, page: 0, size: 20 };
    const page$: Observable<{ content?: TiersReference[] }> = this.nature === 'client'
      ? this.service.rechercherClientsReferentiel(params)
      : this.service.rechercherFournisseursReferentiel(params);
    return page$.pipe(map(p => p.content ?? []));
  }

  private charger(q: string): void {
    this.chargement = true;
    this.rechercher(q?.trim() || undefined)
      .pipe(finalize(() => { this.chargement = false; this.cdr.markForCheck(); }), takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.resultats = res;
          this.afficherDropdown = true;
          this.cdr.markForCheck();
        },
      });
  }

  selectionner(t: TiersReference): void {
    this.tiersCourant = t;
    this.recherche.setValue(this.libelleCourant(), { emitEvent: false });
    this.resultats = [];
    this.afficherDropdown = false;
    this.onChange(t.id ?? null);
    this.tiersSelectionne.emit(t);
    this.cdr.markForCheck();
  }

  effacer(): void {
    if (this.disabled) return;
    this.tiersCourant = null;
    this.recherche.setValue('', { emitEvent: false });
    this.resultats = [];
    this.afficherDropdown = false;
    this.onChange(null);
    this.tiersSelectionne.emit(null);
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
    return this.tiersCourant ? `${this.tiersCourant.code} — ${this.tiersCourant.raisonSociale}` : '';
  }
}
