import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Subject, of, catchError, takeUntil } from 'rxjs';

import { EvaluationService } from '../../../../../services/evaluation.service';
import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { SelecteurAgentComponent } from '../../../../exploitation-v2/terrain/shared/selecteur-agent/selecteur-agent.component';
import {
  EvaluationPeriodique,
  GrilleEvaluation,
  CritereEvaluation,
  NoteEvaluation,
  StatutEvaluation,
  LIBELLES_STATUT_EVALUATION,
  LIBELLES_CATEGORIE_CRITERE,
} from '../../../../../models/evaluation.model';
import { PageResponse } from '../../../../../models/pageResponse.model';

@Component({
  selector: 'app-formulaire-evaluation',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterModule, LucideAngularModule, SelecteurAgentComponent],
  templateUrl: './formulaire-evaluation.component.html',
  styleUrl: './formulaire-evaluation.component.scss',
})
export class FormulaireEvaluationComponent implements OnInit, OnDestroy {

  // ─── State ───────────────────────────────────────────────────────
  evaluationId: string | null = null;
  evaluation: EvaluationPeriodique | null = null;
  grille: GrilleEvaluation | null = null;
  loading = false;
  saving = false;

  // Current step based on statut
  step: 'CREATION' | 'AUTO_EVALUATION' | 'EVALUATION_MANAGER' | 'VALIDE' = 'CREATION';

  // Reference data
  grilles: GrilleEvaluation[] = [];

  // ─── Forms ───────────────────────────────────────────────────────
  createForm!: FormGroup;
  autoEvalForm!: FormGroup;
  managerEvalForm!: FormGroup;

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private evaluationService: EvaluationService,
    private api: DeveloppementRhService,
    private route: ActivatedRoute,
    private router: Router,
    private toastr: ToastrService,
  ) {}

  ngOnInit(): void {
    this.initForms();
    this.evaluationId = this.route.snapshot.paramMap.get('id');

    if (this.evaluationId) {
      this.loadEvaluation(this.evaluationId);
    } else {
      this.step = 'CREATION';
      this.loadReferenceData();
    }
  }

  private initForms(): void {
    this.createForm = this.fb.group({
      employeId: ['', Validators.required],
      grilleId: ['', Validators.required],
      periode: ['', Validators.required],
      typeNotation: ['NUMERIQUE', Validators.required],
    });

    this.autoEvalForm = this.fb.group({
      notes: this.fb.array([]),
      commentaire: [''],
    });

    this.managerEvalForm = this.fb.group({
      notes: this.fb.array([]),
      commentaire: [''],
      objectifs: [''],
      // Facultatif : vide = la fiche du compte connecté (le serveur la choisit et recopie le nom).
      evaluateurId: [''],
    });

    // When grille is selected, load its critères
    this.createForm.get('grilleId')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(grilleId => {
        if (grilleId) this.loadGrille(grilleId);
      });
  }

  private loadReferenceData(): void {
    this.evaluationService.listerGrilles(0, 100).pipe(
      catchError(() => of({ content: [], totalElements: 0 } as PageResponse<GrilleEvaluation>)),
      takeUntil(this.destroy$),
    ).subscribe(res => {
      this.grilles = res.content.filter(g => g.actif);
    });
  }

  private loadEvaluation(id: string): void {
    this.loading = true;
    this.api
      .getByIdEvaluation({ id })
      .pipe(
        catchError(() => {
          this.toastr.error('Impossible de charger l\'évaluation.', 'Erreur');
          this.router.navigate(['/admin/rh/developpement-rh/evaluations']);
          return of(null);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(ev => {
        this.loading = false;
        if (!ev) return;
        this.evaluation = ev as EvaluationPeriodique;
        this.step = this.mapStatutToStep(this.evaluation.statut);

        // Load grille for criteria
        if (ev.grilleId) {
          this.loadGrille(ev.grilleId, this.evaluation);
        }
      });
  }

  private loadGrille(grilleId: string, evaluation?: EvaluationPeriodique): void {
    this.evaluationService
      .getGrilleById(grilleId)
      .pipe(
        catchError(() => of(null)),
        takeUntil(this.destroy$),
      )
      .subscribe(g => {
        if (!g) return;
        this.grille = g;
        if (evaluation) {
          this.buildNotesForms(g.criteres, evaluation);
        }
      });
  }

  private mapStatutToStep(statut: StatutEvaluation): 'CREATION' | 'AUTO_EVALUATION' | 'EVALUATION_MANAGER' | 'VALIDE' {
    switch (statut) {
      case 'BROUILLON': return 'AUTO_EVALUATION';
      case 'AUTO_EVALUATION': return 'EVALUATION_MANAGER';
      case 'EVALUATION_MANAGER':
      case 'VALIDE': return 'VALIDE';
      default: return 'CREATION';
    }
  }

  private buildNotesForms(criteres: CritereEvaluation[], evaluation: EvaluationPeriodique): void {
    // Build auto-eval notes
    const autoNotes = this.autoEvalForm.get('notes') as FormArray;
    autoNotes.clear();
    criteres.forEach(c => {
      const existingNote = evaluation.notesAutoEvaluation?.find(n => n.critereCode === c.code);
      autoNotes.push(this.fb.group({
        critereCode: [c.code],
        critereLibelle: [c.libelle],
        poids: [c.poids],
        categorie: [c.categorie],
        note: [existingNote?.note ?? null, [Validators.required, Validators.min(1), Validators.max(5)]],
        commentaire: [existingNote?.commentaire ?? ''],
      }));
    });
    this.autoEvalForm.patchValue({ commentaire: evaluation.commentaireEmploye ?? '' });

    // Build manager notes
    const managerNotes = this.managerEvalForm.get('notes') as FormArray;
    managerNotes.clear();
    criteres.forEach(c => {
      const existingNote = evaluation.notesManager?.find(n => n.critereCode === c.code);
      managerNotes.push(this.fb.group({
        critereCode: [c.code],
        critereLibelle: [c.libelle],
        poids: [c.poids],
        categorie: [c.categorie],
        note: [existingNote?.note ?? null, [Validators.required, Validators.min(1), Validators.max(5)]],
        commentaire: [existingNote?.commentaire ?? ''],
      }));
    });
    this.managerEvalForm.patchValue({
      commentaire: evaluation.commentaireManager ?? '',
      objectifs: evaluation.objectifsPeriodeSuivante ?? '',
    });
  }

  // ─── Computed ────────────────────────────────────────────────────

  get autoEvalNotes(): FormArray {
    return this.autoEvalForm.get('notes') as FormArray;
  }

  get managerNotes(): FormArray {
    return this.managerEvalForm.get('notes') as FormArray;
  }

  get noteGlobaleAutoEval(): number | null {
    return this.computeWeightedAverage(this.autoEvalNotes);
  }

  get noteGlobaleManager(): number | null {
    return this.computeWeightedAverage(this.managerNotes);
  }

  private computeWeightedAverage(notesArray: FormArray): number | null {
    if (notesArray.length === 0) return null;
    let totalPoids = 0;
    let totalWeighted = 0;
    let hasNotes = false;

    for (const ctrl of notesArray.controls) {
      const note = ctrl.get('note')?.value;
      const poids = ctrl.get('poids')?.value ?? 0;
      if (note != null && note > 0) {
        hasNotes = true;
        totalWeighted += note * poids;
        totalPoids += poids;
      }
    }
    if (!hasNotes || totalPoids === 0) return null;
    return totalWeighted / totalPoids;
  }

  getCategorieLabel(cat: string): string {
    return LIBELLES_CATEGORIE_CRITERE[cat as keyof typeof LIBELLES_CATEGORIE_CRITERE] ?? cat;
  }

  getStatutLabel(s: StatutEvaluation): string {
    return LIBELLES_STATUT_EVALUATION[s] ?? s;
  }

  // ─── Actions ─────────────────────────────────────────────────────

  creerEvaluation(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    this.saving = true;
    const val = this.createForm.value;
    // 1d-2 : l'évalué par son id ; matricule, nom, département et poste recopiés par le serveur.
    this.api.createEvaluation({ body: {
      employeId: val.employeId,
      grilleId: val.grilleId,
      periode: val.periode,
      typeNotation: val.typeNotation,
    } })
      .pipe(
        catchError(err => {
          this.saving = false;
          this.toastr.error(err?.error?.message ?? 'Erreur lors de la création.', 'Erreur');
          return of(null);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(result => {
        this.saving = false;
        if (!result) return;
        this.toastr.success('Évaluation créée avec succès.', 'Succès');
        this.router.navigate(['/admin/rh/developpement-rh/evaluations', result.id]);
      });
  }

  soumettreAutoEvaluation(): void {
    if (this.autoEvalForm.invalid) {
      this.autoEvalForm.markAllAsTouched();
      this.toastr.warning('Veuillez noter tous les critères.', 'Formulaire incomplet');
      return;
    }

    this.saving = true;
    const notes: NoteEvaluation[] = this.autoEvalNotes.controls.map(c => ({
      critereCode: c.get('critereCode')?.value,
      note: c.get('note')?.value,
      commentaire: c.get('commentaire')?.value || undefined,
    }));

    this.api
      .autoEvaluerEvaluation({ id: this.evaluationId!, body: {
        notesAutoEvaluation: notes,
        commentaireEmploye: this.autoEvalForm.get('commentaire')?.value ?? '',
      } })
      .pipe(
        catchError(err => {
          this.saving = false;
          this.toastr.error(err?.error?.message ?? 'Erreur lors de la soumission.', 'Erreur');
          return of(null);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(result => {
        this.saving = false;
        if (!result) return;
        this.toastr.success('Auto-évaluation soumise.', 'Succès');
        this.evaluation = result as EvaluationPeriodique;
        this.step = 'EVALUATION_MANAGER';
      });
  }

  soumettreEvaluationManager(): void {
    if (this.managerEvalForm.invalid) {
      this.managerEvalForm.markAllAsTouched();
      this.toastr.warning('Veuillez noter tous les critères.', 'Formulaire incomplet');
      return;
    }

    this.saving = true;
    const notes: NoteEvaluation[] = this.managerNotes.controls.map(c => ({
      critereCode: c.get('critereCode')?.value,
      note: c.get('note')?.value,
      commentaire: c.get('commentaire')?.value || undefined,
    }));

    this.api
      .evaluerManagerEvaluation({ id: this.evaluationId!, body: {
        notesManager: notes,
        commentaireManager: this.managerEvalForm.get('commentaire')?.value ?? '',
        objectifsPeriodeSuivante: this.managerEvalForm.get('objectifs')?.value ?? '',
        evaluateurId: this.managerEvalForm.get('evaluateurId')?.value || undefined,
      } })
      .pipe(
        catchError(err => {
          this.saving = false;
          this.toastr.error(err?.error?.message ?? 'Erreur lors de la soumission.', 'Erreur');
          return of(null);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(result => {
        this.saving = false;
        if (!result) return;
        this.toastr.success('Évaluation manager soumise.', 'Succès');
        this.evaluation = result as EvaluationPeriodique;
        this.step = 'VALIDE';
      });
  }

  validerEvaluation(): void {
    if (!this.evaluationId) return;
    this.saving = true;

    // Le validateur est le compte connecté (pris du jeton par le serveur).
    this.api.validerEvaluation({ id: this.evaluationId, body: {} })
      .pipe(
        catchError(err => {
          this.saving = false;
          this.toastr.error(err?.error?.message ?? 'Erreur lors de la validation.', 'Erreur');
          return of(null);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(result => {
        this.saving = false;
        if (!result) return;
        this.toastr.success('Évaluation validée.', 'Succès');
        this.evaluation = result as EvaluationPeriodique;
      });
  }

  genererBesoinFormation(): void {
    if (!this.evaluation) return;

    // Identify weak criteria (note < 3) from manager notes
    const lacunes = this.managerNotes.controls
      .filter(c => (c.get('note')?.value ?? 0) < 3)
      .map(c => c.get('critereLibelle')?.value);

    if (lacunes.length === 0) {
      this.toastr.info('Aucune lacune identifiée (toutes les notes >= 3).', 'Information');
      return;
    }

    // 1d-2 : l'employé par son id seulement ; son identité est recopiée par le serveur.
    this.api.createBesoinFormation({ body: {
      employeId: this.evaluation.employeId,
      competenceLacune: `Lacunes identifiées lors de l'évaluation ${this.evaluation.periode} : ${lacunes.join(', ')}`,
      priorite: 'MOYENNE',
      source: 'EVALUATION',
      statut: 'IDENTIFIE',
      dateIdentification: new Date().toISOString().split('T')[0],
    } })
      .pipe(
        catchError(() => {
          this.toastr.error('Erreur lors de la création du besoin de formation.', 'Erreur');
          return of(null);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(result => {
        if (!result) return;
        this.toastr.success('Besoin de formation créé avec succès.', 'Succès');
      });
  }

  retour(): void {
    this.router.navigate(['/admin/rh/developpement-rh/evaluations']);
  }

  // ─── Note display helpers ────────────────────────────────────────

  getNoteColor(note: number): string {
    if (note >= 4) return 'text-green-600';
    if (note >= 3) return 'text-blue-600';
    if (note >= 2) return 'text-amber-600';
    return 'text-red-600';
  }

  getAutoEvalNoteForCritere(code: string): number | null {
    const note = this.evaluation?.notesAutoEvaluation?.find(n => n.critereCode === code);
    return note?.note ?? null;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
