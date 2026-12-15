import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Subject, of, catchError, finalize, takeUntil } from 'rxjs';

import { EvaluationService } from '../../../../../../services/evaluation.service';
import {
  GrilleEvaluation,
} from '../../../../../../models/evaluation.model';
import { PageResponse } from '../../../../../../models/pageResponse.model';
import { DeveloppementRhService } from '../../../../../../api/services/developpement-rh.service';

/** Longueur minimale du motif de désactivation (contrôlée aussi par le serveur). */
export const MOTIF_MINIMUM = 10;

@Component({
  selector: 'app-liste-grilles',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, LucideAngularModule],
  templateUrl: './liste-grilles.component.html',
  styleUrl: './liste-grilles.component.scss',
})
export class ListeGrillesComponent implements OnInit, OnDestroy {

  grilles: GrilleEvaluation[] = [];
  total = 0;
  totalPages = 0;

  page = 0;
  size = 10;
  q = '';

  loading = false;

  /** Grille dont on saisit le motif de désactivation (panneau sous la ligne). */
  enDesactivation: GrilleEvaluation | null = null;
  motif = '';
  erreur: string | null = null;
  envoi = false;
  readonly motifMinimum = MOTIF_MINIMUM;

  private destroy$ = new Subject<void>();

  constructor(
    private evaluationService: EvaluationService,
    private router: Router,
    private toastr: ToastrService,
    private api: DeveloppementRhService,
  ) {}

  ngOnInit(): void {
    this.loadGrilles();
  }

  loadGrilles(): void {
    this.loading = true;
    this.evaluationService
      .listerGrilles(this.page, this.size, this.q || undefined)
      .pipe(
        catchError(err => {
          this.handleError(err);
          return of({ content: [], totalElements: 0 } as PageResponse<GrilleEvaluation>);
        }),
        finalize(() => (this.loading = false)),
        takeUntil(this.destroy$),
      )
      .subscribe(res => {
        this.grilles = res.content;
        this.total = res.totalElements ?? 0;
        this.totalPages = Math.ceil(this.total / this.size);
      });
  }

  rechercher(): void { this.page = 0; this.loadGrilles(); }
  resetRecherche(): void { this.q = ''; this.page = 0; this.loadGrilles(); }

  nouvelle(): void {
    this.router.navigate(['/admin/rh/developpement-rh/evaluations/grilles/nouvelle']);
  }

  modifier(g: GrilleEvaluation): void {
    if (!g.id) return;
    this.router.navigate(['/admin/rh/developpement-rh/evaluations/grilles', g.id, 'modifier']);
  }

  // ─── Désactivation motivée et réactivation (pas de suppression) ───────────

  get motifValide(): boolean {
    return this.motif.trim().length >= MOTIF_MINIMUM;
  }

  ouvrirDesactivation(g: GrilleEvaluation): void {
    this.enDesactivation = g;
    this.motif = '';
    this.erreur = null;
  }

  fermerDesactivation(): void {
    this.enDesactivation = null;
    this.motif = '';
    this.erreur = null;
  }

  confirmerDesactivation(): void {
    const g = this.enDesactivation;
    if (!g?.id || !this.motifValide || this.envoi) return;
    this.envoi = true;
    this.erreur = null;
    this.api.desactiverGrilleEvaluation({ id: g.id, body: { motif: this.motif.trim() } })
      .pipe(finalize(() => (this.envoi = false)), takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.toastr.success('Grille désactivée.', 'Succès');
          this.fermerDesactivation();
          this.loadGrilles();
        },
        error: err => (this.erreur = this.messageErreur(err)),
      });
  }

  reactiver(g: GrilleEvaluation): void {
    if (!g.id || this.envoi) return;
    this.envoi = true;
    this.api.reactiverGrilleEvaluation({ id: g.id })
      .pipe(finalize(() => (this.envoi = false)), takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.toastr.success('Grille réactivée.', 'Succès');
          this.loadGrilles();
        },
        error: err => this.toastr.error(this.messageErreur(err), 'Erreur'),
      });
  }

  private messageErreur(err: { status?: number; error?: { message?: string } }): string {
    if (err?.status === 403) return 'Vous n\'avez pas le droit de valider sur les évaluations.';
    if (err?.status === 0) return 'Serveur injoignable.';
    return err?.error?.message ?? 'Une erreur est survenue.';
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  getStatutClasses(actif: boolean): string {
    return actif
      ? 'bg-green-100 text-green-700 border border-green-200'
      : 'bg-gray-100 text-gray-600 border border-gray-200';
  }

  // ─── Pagination ──────────────────────────────────────────────────────────
  nextPage(): void { if (this.page + 1 < this.totalPages) { this.page++; this.loadGrilles(); } }
  prevPage(): void { if (this.page > 0) { this.page--; this.loadGrilles(); } }

  trackById(_: number, g: GrilleEvaluation): string { return g.id ?? g.titre; }

  private handleError(err: { status?: number }): void {
    console.error(err);
    if (err?.status === 0) this.toastr.error('Serveur injoignable.', 'Erreur réseau');
    else this.toastr.error('Une erreur est survenue.', 'Erreur');
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
