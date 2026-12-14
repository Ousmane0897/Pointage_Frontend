import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Subject, of, catchError, takeUntil } from 'rxjs';

import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { FormationDto } from '../../../../../api/models/formation-dto';
import { SelecteurAgentComponent } from '../../../../exploitation-v2/terrain/shared/selecteur-agent/selecteur-agent.component';

@Component({
  selector: 'app-formulaire-formation',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterModule, LucideAngularModule, SelecteurAgentComponent],
  templateUrl: './formulaire-formation.component.html',
  styleUrl: './formulaire-formation.component.scss',
})
export class FormulaireFormationComponent implements OnInit, OnDestroy {

  form!: FormGroup;
  isEditMode = false;
  formationId: string | null = null;
  loading = false;
  saving = false;
  competenceInput = '';
  competences: string[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private api: DeveloppementRhService,
    private route: ActivatedRoute,
    private router: Router,
    private toastr: ToastrService,
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.formationId = this.route.snapshot.paramMap.get('id');
    if (this.formationId) {
      this.isEditMode = true;
      this.loadFormation(this.formationId);
    }
  }

  private initForm(): void {
    this.form = this.fb.group({
      titre: ['', [Validators.required, Validators.minLength(3)]],
      description: ['', Validators.required],
      dureeHeures: [1, [Validators.required, Validators.min(1)]],
      typeFormateur: ['INTERNE', Validators.required],
      // INTERNE : fiche du Personnel (nom recopié par le serveur) ; EXTERNE : nom en texte libre (1d-2).
      formateurEmployeId: [''],
      formateurNom: [''],
      coutFcfa: [0, [Validators.required, Validators.min(0)]],
      actif: [true],
    });
    this.form.get('typeFormateur')!.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe(t => this.appliquerTypeFormateur(t));
    this.appliquerTypeFormateur(this.form.get('typeFormateur')!.value);
  }

  get formateurInterne(): boolean {
    return this.form.get('typeFormateur')!.value === 'INTERNE';
  }

  private appliquerTypeFormateur(type: string): void {
    const fiche = this.form.get('formateurEmployeId')!;
    const nom = this.form.get('formateurNom')!;
    if (type === 'INTERNE') {
      fiche.setValidators(Validators.required);
      nom.clearValidators();
    } else {
      fiche.clearValidators();
      fiche.setValue('', { emitEvent: false });
      nom.setValidators(Validators.required);
    }
    fiche.updateValueAndValidity({ emitEvent: false });
    nom.updateValueAndValidity({ emitEvent: false });
  }

  private loadFormation(id: string): void {
    this.loading = true;
    this.api.getByIdFormation({ id }).pipe(
      catchError(() => { this.toastr.error('Impossible de charger la formation.', 'Erreur'); this.router.navigate(['/admin/rh/developpement-rh/formations']); return of(null); }),
      takeUntil(this.destroy$),
    ).subscribe(f => {
      this.loading = false;
      if (!f) return;
      this.form.patchValue({
        titre: f.titre, description: f.description, dureeHeures: f.dureeHeures,
        typeFormateur: f.typeFormateur, formateurEmployeId: f.formateurEmployeId ?? '',
        formateurNom: f.typeFormateur === 'EXTERNE' ? f.formateurNom ?? '' : '',
        coutFcfa: f.coutFcfa, actif: f.actif,
      });
      this.competences = [...(f.competencesVisees ?? [])];
    });
  }

  ajouterCompetence(): void {
    const c = this.competenceInput.trim();
    if (c && !this.competences.includes(c)) {
      this.competences.push(c);
    }
    this.competenceInput = '';
  }

  retirerCompetence(index: number): void {
    this.competences.splice(index, 1);
  }

  enregistrer(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const body = this.construirePayload();
    const obs$ = this.isEditMode
      ? this.api.updateFormation({ id: this.formationId!, body })
      : this.api.createFormation({ body });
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
      this.toastr.success(this.isEditMode ? 'Formation modifiée.' : 'Formation créée.', 'Succès');
      this.router.navigate(['/admin/rh/developpement-rh/formations']);
    });
  }

  /** INTERNE : l'id de la fiche seulement ; EXTERNE : le nom saisi, sans fiche. */
  construirePayload(): FormationDto {
    const v = this.form.getRawValue();
    const interne = v.typeFormateur === 'INTERNE';
    return {
      titre: v.titre,
      description: v.description,
      dureeHeures: v.dureeHeures,
      typeFormateur: v.typeFormateur,
      formateurEmployeId: interne ? v.formateurEmployeId : undefined,
      formateurNom: interne ? undefined : v.formateurNom,
      coutFcfa: v.coutFcfa,
      actif: v.actif,
      competencesVisees: this.competences,
    };
  }

  annuler(): void { this.router.navigate(['/admin/rh/developpement-rh/formations']); }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
