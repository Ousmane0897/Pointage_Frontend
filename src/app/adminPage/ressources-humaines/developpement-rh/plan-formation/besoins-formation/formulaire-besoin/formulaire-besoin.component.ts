import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Subject, of, catchError, takeUntil } from 'rxjs';

import { FormationService } from '../../../../../../services/formation.service';
import { Formation } from '../../../../../../models/formation.model';
import { PageResponse } from '../../../../../../models/pageResponse.model';
import { DeveloppementRhService } from '../../../../../../api/services/developpement-rh.service';
import { BesoinFormationDto } from '../../../../../../api/models/besoin-formation-dto';
import { IdentiteEmployeDto } from '../../../../../../api/models/identite-employe-dto';
import { SelecteurAgentComponent } from '../../../../../exploitation-v2/terrain/shared/selecteur-agent/selecteur-agent.component';

@Component({
  selector: 'app-formulaire-besoin',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule, SelecteurAgentComponent],
  templateUrl: './formulaire-besoin.component.html',
  styleUrl: './formulaire-besoin.component.scss',
})
export class FormulaireBesoinComponent implements OnInit, OnDestroy {

  form!: FormGroup;
  isEditMode = false;
  besoinId: string | null = null;
  loading = false;
  saving = false;
  /** Département de l'employé choisi, affiché seulement : le serveur le recopie depuis la fiche (1d-2). */
  departementAffiche = '';
  formations: Formation[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private formationService: FormationService,
    private api: DeveloppementRhService,
    private route: ActivatedRoute,
    private router: Router,
    private toastr: ToastrService,
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadFormations();
    this.besoinId = this.route.snapshot.paramMap.get('id');
    if (this.besoinId) {
      this.isEditMode = true;
      this.loadBesoin(this.besoinId);
    }
  }

  private initForm(): void {
    this.form = this.fb.group({
      employeId: ['', Validators.required],
      competenceLacune: ['', Validators.required],
      priorite: ['MOYENNE', Validators.required],
      formationSuggereId: [''],
      source: ['MANAGER', Validators.required],
      statut: ['IDENTIFIE', Validators.required],
    });
  }

  onEmployeChoisi(e: IdentiteEmployeDto | null): void {
    this.departementAffiche = e?.departement ?? '';
  }

  private loadFormations(): void {
    this.formationService.lister(0, 200).pipe(
      catchError(() => of({ content: [], totalElements: 0 } as PageResponse<Formation>)),
      takeUntil(this.destroy$),
    ).subscribe(res => (this.formations = res.content));
  }

  private loadBesoin(id: string): void {
    this.loading = true;
    this.api.getByIdBesoinFormation({ id }).pipe(
      catchError(() => {
        this.toastr.error('Impossible de charger le besoin.', 'Erreur');
        this.router.navigate(['/admin/rh/developpement-rh/formations/besoins']);
        return of(null);
      }),
      takeUntil(this.destroy$),
    ).subscribe(besoin => {
      this.loading = false;
      if (!besoin) return;
      // 1d-2 : l'employé d'un besoin ne change pas après la création.
      this.form.get('employeId')!.disable();
      this.departementAffiche = besoin.departement ?? '';
      this.form.patchValue({
        employeId: besoin.employeId,
        competenceLacune: besoin.competenceLacune,
        priorite: besoin.priorite,
        formationSuggereId: besoin.formationSuggereId || '',
        source: besoin.source,
        statut: besoin.statut,
      });
    });
  }

  /** Corps envoyé : l'employé par son id ; nom, matricule et département recopiés par le serveur. */
  construirePayload(): BesoinFormationDto {
    const v = this.form.getRawValue();
    return {
      employeId: v.employeId,
      competenceLacune: v.competenceLacune,
      priorite: v.priorite,
      formationSuggereId: v.formationSuggereId || undefined,
      source: v.source,
      statut: v.statut,
      dateIdentification: new Date().toISOString().split('T')[0],
    };
  }

  enregistrer(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const body = this.construirePayload();
    const obs$ = this.isEditMode
      ? this.api.updateBesoinFormation({ id: this.besoinId!, body })
      : this.api.createBesoinFormation({ body });

    obs$.pipe(
      catchError(err => {
        this.saving = false;
        this.toastr.error(err?.error?.message ?? 'Erreur lors de l\'enregistrement.', 'Erreur');
        return of(null);
      }),
      takeUntil(this.destroy$),
    ).subscribe(r => {
      this.saving = false;
      if (!r) return;
      this.toastr.success(this.isEditMode ? 'Besoin modifié.' : 'Besoin créé.', 'Succès');
      this.router.navigate(['/admin/rh/developpement-rh/formations/besoins']);
    });
  }

  annuler(): void { this.router.navigate(['/admin/rh/developpement-rh/formations/besoins']); }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
