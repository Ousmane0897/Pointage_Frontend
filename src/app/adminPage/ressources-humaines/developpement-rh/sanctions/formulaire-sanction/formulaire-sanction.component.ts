import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { Subject, of, catchError, takeUntil } from 'rxjs';

import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { SanctionDto } from '../../../../../api/models/sanction-dto';
import { LIBELLES_TYPE_SANCTION } from '../../../../../models/sanction.model';
import { SelecteurAgentComponent } from '../../../../exploitation-v2/terrain/shared/selecteur-agent/selecteur-agent.component';

@Component({
  selector: 'app-formulaire-sanction',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule, SelecteurAgentComponent],
  templateUrl: './formulaire-sanction.component.html',
  styleUrl: './formulaire-sanction.component.scss',
})
export class FormulaireSanctionComponent implements OnInit, OnDestroy {

  form!: FormGroup;
  isEditMode = false;
  sanctionId: string | null = null;
  loading = false;
  saving = false;

  typesSanction = Object.entries(LIBELLES_TYPE_SANCTION).map(([value, label]) => ({ value, label }));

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

    this.sanctionId = this.route.snapshot.paramMap.get('id');
    if (this.sanctionId) {
      this.isEditMode = true;
      this.loadSanction(this.sanctionId);
    }
  }

  private initForm(): void {
    this.form = this.fb.group({
      employeId: ['', Validators.required],
      type: ['', Validators.required],
      motif: ['', [Validators.required, Validators.minLength(10)]],
      description: [''],
      dateFaits: ['', Validators.required],
      dateSanction: ['', Validators.required],
      dateConvocation: [''],
      dateEntretien: [''],
      dateNotification: [''],
      dureeMiseAPied: [null],
      commentaire: [''],
    });

    // Validation conditionnelle : durée obligatoire pour mise à pied
    this.form.get('type')!.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(type => {
      const dureeCtrl = this.form.get('dureeMiseAPied')!;
      if (type === 'MISE_A_PIED') {
        dureeCtrl.setValidators([Validators.required, Validators.min(1), Validators.max(8)]);
      } else {
        dureeCtrl.clearValidators();
        dureeCtrl.setValue(null);
      }
      dureeCtrl.updateValueAndValidity();
    });
  }

  private loadSanction(id: string): void {
    this.loading = true;
    this.api
      .getByIdSanction({ id })
      .pipe(
        catchError(() => {
          this.toastr.error('Impossible de charger la sanction.', 'Erreur');
          this.router.navigate(['/admin/rh/developpement-rh/sanctions']);
          return of(null);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(s => {
        this.loading = false;
        if (!s) return;
        // 1d-2 : l'employé d'une sanction ne change pas (identité recopiée par le serveur à la création).
        this.form.get('employeId')!.disable();
        this.form.patchValue({
          employeId: s.employeId,
          type: s.type,
          motif: s.motif,
          description: s.description ?? '',
          dateFaits: s.dateFaits,
          dateSanction: s.dateSanction,
          dateConvocation: s.dateConvocation ?? '',
          dateEntretien: s.dateEntretien ?? '',
          dateNotification: s.dateNotification ?? '',
          dureeMiseAPied: s.dureeMiseAPied ?? null,
          commentaire: s.commentaire ?? '',
        });
      });
  }

  /**
   * Vérifie le délai minimum de 3 jours ouvrés entre convocation et entretien.
   */
  get delaiConvocationValide(): boolean {
    const conv = this.form.get('dateConvocation')?.value;
    const ent = this.form.get('dateEntretien')?.value;
    if (!conv || !ent) return true;
    const diffMs = new Date(ent).getTime() - new Date(conv).getTime();
    const diffJours = diffMs / (1000 * 60 * 60 * 24);
    return diffJours >= 3;
  }

  enregistrer(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.delaiConvocationValide) {
      this.toastr.warning('Le délai entre convocation et entretien doit être d\'au moins 3 jours.', 'Procédure');
      return;
    }

    this.saving = true;
    const body = this.construirePayload();

    const obs$ = this.isEditMode
      ? this.api.updateSanction({ id: this.sanctionId!, body })
      : this.api.createSanction({ body });

    obs$.pipe(
      catchError(err => {
        this.saving = false;
        this.toastr.error(err?.error?.message ?? 'Erreur lors de l\'enregistrement.', 'Erreur');
        return of(null);
      }),
      takeUntil(this.destroy$),
    ).subscribe(result => {
      this.saving = false;
      if (!result) return;
      this.toastr.success(
        this.isEditMode ? 'Sanction modifiée.' : 'Sanction créée.',
        'Succès',
      );
      this.router.navigate(['/admin/rh/developpement-rh/sanctions']);
    });
  }

  /**
   * JSON envoyé au serveur (1d-2) : l'employé par son id seulement ; matricule, nom, prénom et
   * département sont recopiés depuis la fiche du Personnel par le serveur.
   */
  construirePayload(): SanctionDto {
    const v = this.form.getRawValue();
    const vide = (x: string | null | undefined) => (x ? x : undefined);
    return {
      employeId: v.employeId,
      type: v.type,
      motif: v.motif,
      description: vide(v.description),
      dateFaits: v.dateFaits,
      dateSanction: v.dateSanction,
      dateConvocation: vide(v.dateConvocation),
      dateEntretien: vide(v.dateEntretien),
      dateNotification: vide(v.dateNotification),
      dureeMiseAPied: v.dureeMiseAPied || undefined,
      commentaire: vide(v.commentaire),
    };
  }

  annuler(): void {
    this.router.navigate(['/admin/rh/developpement-rh/sanctions']);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
