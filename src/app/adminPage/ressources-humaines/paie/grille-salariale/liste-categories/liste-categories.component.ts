import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import {
  BehaviorSubject,
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  of,
  switchMap,
  takeUntil,
} from 'rxjs';

import { GrilleSalarialeService } from '../../../../../services/grille-salariale.service';
import {
  CategorieProfessionnelle,
  FiltreGrilleSalariale,
  RegimeIpres,
} from '../../../../../models/grille-salariale.model';
import { ChampMasqueComponent } from '../../../../../shared/champ-masque/champ-masque.component';
import { MatDialog } from '@angular/material/dialog';
import { DroitsService } from '../../../../../services/droits.service';
import {
  DesactivationDialogComponent,
  DesactivationDialogResult,
  messageRefusDesactivation,
} from '../../../../../shared/desactivation-dialog/desactivation-dialog.component';

@Component({
  selector: 'app-liste-categories',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule, ChampMasqueComponent],
  templateUrl: './liste-categories.component.html',
  styleUrl: './liste-categories.component.scss',
})
export class ListeCategoriesComponent implements OnInit, OnDestroy {

  categories: CategorieProfessionnelle[] = [];
  loading = false;
  errorMessage = '';

  filtresForm: FormGroup;
  readonly peutSaisir: boolean;
  readonly peutDesactiver: boolean;
  readonly peutTrancher: boolean;
  private refresh$ = new BehaviorSubject<void>(undefined);
  private destroy$ = new Subject<void>();

  constructor(
    private grilleService: GrilleSalarialeService,
    private fb: FormBuilder,
    private router: Router,
    private toastr: ToastrService,
    private dialog: MatDialog,
    droits: DroitsService,
  ) {
    this.peutSaisir = droits.peut('rh.grilleSalariale', 'SAISIE');
    this.peutDesactiver = droits.peut('rh.grilleSalariale', 'TOUT');
    this.peutTrancher = droits.peut('rh.grilleSalariale', 'VALIDATION');
    this.filtresForm = this.fb.group({
      q: [''],
      regimeIpres: [''],
      actif: [''],
    });
  }

  ngOnInit(): void {
    this.filtresForm.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.refresh$.next());

    this.refresh$
      .pipe(
        switchMap(() => {
          this.loading = true;
          this.errorMessage = '';
          return this.grilleService.lister(this.buildFiltres()).pipe(
            catchError(() => {
              this.errorMessage = 'Impossible de charger la grille salariale.';
              return of([] as CategorieProfessionnelle[]);
            }),
            finalize(() => (this.loading = false)),
          );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(data => (this.categories = data));
  }

  private buildFiltres(): FiltreGrilleSalariale {
    const v = this.filtresForm.value;
    const f: FiltreGrilleSalariale = {};
    if (v.q) f.q = v.q;
    if (v.regimeIpres) f.regimeIpres = v.regimeIpres as RegimeIpres;
    if (v.actif !== '' && v.actif !== null && v.actif !== undefined) {
      f.actif = v.actif === 'true' || v.actif === true;
    }
    return f;
  }

  resetFilters(): void {
    this.filtresForm.reset({ q: '', regimeIpres: '', actif: '' });
  }

  nouvelle(): void {
    this.router.navigate(['/admin/rh/paie/grille-salariale/nouvelle']);
  }

  modifier(cat: CategorieProfessionnelle): void {
    if (!cat.id) return;
    this.router.navigate(['/admin/rh/paie/grille-salariale', cat.id, 'modifier']);
  }

  /** Désactivation motivée (TOUT) ; refusée (409 `GRILLE_UTILISEE`) tant que des employés actifs y sont rattachés. */
  desactiver(cat: CategorieProfessionnelle): void {
    if (!cat.id) return;
    const id = cat.id;
    this.dialog
      .open<DesactivationDialogComponent, unknown, DesactivationDialogResult | null>(DesactivationDialogComponent, {
        width: '480px',
        data: {
          titre: 'Désactiver la grille',
          libelle: `${cat.code} — ${cat.libelle}`,
          consequences: ["Elle n'est plus proposée au calcul des bulletins ; ses versions et son historique sont conservés."],
        },
      })
      .afterClosed()
      .subscribe(res => {
        if (!res) return;
        this.grilleService.desactiver(id, res.motif).pipe(takeUntil(this.destroy$)).subscribe({
          next: () => {
            this.toastr.success('Grille désactivée.');
            this.refresh$.next();
          },
          error: err => this.toastr.error(messageRefusDesactivation(err, 'Désactivation impossible.')),
        });
      });
  }

  reactiver(cat: CategorieProfessionnelle): void {
    if (!cat.id) return;
    this.grilleService.reactiver(cat.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.toastr.success('Grille réactivée.');
        this.refresh$.next();
      },
      error: err => this.toastr.error(messageRefusDesactivation(err, 'Réactivation impossible.')),
    });
  }

  formaterFCFA(n: number): string {
    return new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0)) + ' FCFA';
  }

  totalPrimes(cat: CategorieProfessionnelle): number {
    return (cat.primes ?? []).reduce((s, p) => s + (p.montant || 0), 0);
  }

  totalIndemnites(cat: CategorieProfessionnelle): number {
    return (cat.indemnites ?? []).reduce((s, i) => s + (i.montant || 0), 0);
  }

  trackById(_: number, c: CategorieProfessionnelle): string {
    return c.id ?? c.code;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
