import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { Subject, takeUntil } from 'rxjs';

import { GrilleSalarialeService } from '../../../../../services/grille-salariale.service';
import { CategorieProfessionnelle, VersionGrille } from '../../../../../models/grille-salariale.model';
import { DroitsService } from '../../../../../services/droits.service';
import { MatDialog } from '@angular/material/dialog';
import {
  DesactivationDialogComponent,
  DesactivationDialogResult,
} from '../../../../../shared/desactivation-dialog/desactivation-dialog.component';
import { ChampMasqueComponent, estMasque } from '../../../../../shared/champ-masque/champ-masque.component';

@Component({
  selector: 'app-formulaire-categorie',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule, ChampMasqueComponent],
  templateUrl: './formulaire-categorie.component.html',
  styleUrl: './formulaire-categorie.component.scss',
})
export class FormulaireCategorieComponent implements OnInit, OnDestroy {

  form: FormGroup;
  editingId: string | null = null;
  loading = false;
  saving = false;
  /** Salaire de base masqué par le serveur (compte sans le droit SALAIRES, 1g). */
  salaireMasque = false;

  /** Grille chargée (modification) : versions, verrou optimiste, état. */
  categorie: CategorieProfessionnelle | null = null;
  /**
   * Modification : la rémunération (salaire, primes, indemnités) ne change que par une version datée (1f).
   * Les champs restent en lecture tant qu'aucune version n'est en préparation.
   */
  preparationVersion = false;
  /** Création : date d'effet de la première version ; modification : de la version préparée (mois, yyyy-MM). */
  readonly versionForm: FormGroup;
  readonly peutSaisir: boolean;
  readonly peutAnnulerVersion: boolean;
  /** Mois minimal d'une date d'effet (jamais passée). */
  readonly moisMin: string;
  erreurServeur = '';

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private grilleService: GrilleSalarialeService,
    private route: ActivatedRoute,
    private router: Router,
    private toastr: ToastrService,
    private dialog: MatDialog,
    droits: DroitsService,
  ) {
    this.peutSaisir = droits.peut('rh.grilleSalariale', 'SAISIE');
    this.peutAnnulerVersion = droits.peut('rh.grilleSalariale', 'VALIDATION');
    this.moisMin = moisCourant();
    this.versionForm = this.fb.group({
      mois: [this.moisMin, Validators.required],
      motif: ['', [Validators.minLength(10), Validators.maxLength(500)]],
    });
    this.form = this.fb.group({
      code: ['', [Validators.required, Validators.maxLength(30)]],
      libelle: ['', [Validators.required, Validators.maxLength(100)]],
      description: [''],
      salaireBase: [0, [Validators.required, Validators.min(0)]],
      regimeIpres: ['REGIME_GENERAL', Validators.required],
      tauxAtMp: [null],
      primes: this.fb.array([]),
      indemnites: this.fb.array([]),
      prets: this.fb.array([]),
      avancesSurSalaire: this.fb.array([]),
      retenues: this.fb.array([]),
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.editingId = id;
      this.charger(id);
    }
  }

  get primes(): FormArray { return this.form.get('primes') as FormArray; }
  get indemnites(): FormArray { return this.form.get('indemnites') as FormArray; }
  get prets(): FormArray { return this.form.get('prets') as FormArray; }
  get avances(): FormArray { return this.form.get('avancesSurSalaire') as FormArray; }
  get retenues(): FormArray { return this.form.get('retenues') as FormArray; }

  ajouterPrime(): void {
    this.primes.push(this.fb.group({
      libelle: ['', Validators.required],
      montant: [0, [Validators.required, Validators.min(0)]],
      imposable: [true],
      soumiseIpres: [true],
      soumiseCss: [true],
    }));
  }

  retirerPrime(i: number): void {
    this.primes.removeAt(i);
  }

  ajouterIndemnite(): void {
    this.indemnites.push(this.fb.group({
      libelle: ['', Validators.required],
      montant: [0, [Validators.required, Validators.min(0)]],
      imposable: [false],
    }));
  }

  retirerIndemnite(i: number): void {
    this.indemnites.removeAt(i);
  }

  ajouterPret(): void {
    this.prets.push(this.fb.group({
      libelle: ['', Validators.required],
      montant: [0, [Validators.required, Validators.min(0)]],
      dureeMois: [1, [Validators.required, Validators.min(1)]],
    }));
  }

  retirerPret(i: number): void {
    this.prets.removeAt(i);
  }

  ajouterAvance(): void {
    this.avances.push(this.fb.group({
      libelle: ['', Validators.required],
      montant: [0, [Validators.required, Validators.min(0)]],
      dureeMois: [1, [Validators.required, Validators.min(1)]],
    }));
  }

  retirerAvance(i: number): void {
    this.avances.removeAt(i);
  }

  ajouterRetenue(): void {
    this.retenues.push(this.fb.group({
      libelle: ['', Validators.required],
      montant: [0, [Validators.required, Validators.min(0)]],
    }));
  }

  retirerRetenue(i: number): void {
    this.retenues.removeAt(i);
  }

  private charger(id: string): void {
    this.loading = true;
    this.grilleService.getById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: cat => {
          this.primes.clear();
          this.indemnites.clear();
          this.prets.clear();
          this.avances.clear();
          this.retenues.clear();
          (cat.primes ?? []).forEach(p => this.primes.push(this.fb.group({
            libelle: [p.libelle, Validators.required],
            montant: [p.montant, [Validators.required, Validators.min(0)]],
            imposable: [p.imposable],
            soumiseIpres: [p.soumiseIpres],
            soumiseCss: [p.soumiseCss],
          })));
          (cat.indemnites ?? []).forEach(i => this.indemnites.push(this.fb.group({
            libelle: [i.libelle, Validators.required],
            montant: [i.montant, [Validators.required, Validators.min(0)]],
            imposable: [i.imposable],
          })));
          (cat.prets ?? []).forEach(p => this.prets.push(this.fb.group({
            libelle: [p.libelle, Validators.required],
            montant: [p.montant, [Validators.required, Validators.min(0)]],
            dureeMois: [p.dureeMois, [Validators.required, Validators.min(1)]],
          })));
          (cat.avancesSurSalaire ?? []).forEach(a => this.avances.push(this.fb.group({
            libelle: [a.libelle, Validators.required],
            montant: [a.montant, [Validators.required, Validators.min(0)]],
            dureeMois: [a.dureeMois, [Validators.required, Validators.min(1)]],
          })));
          (cat.retenues ?? []).forEach(r => this.retenues.push(this.fb.group({
            libelle: [r.libelle, Validators.required],
            montant: [r.montant, [Validators.required, Validators.min(0)]],
          })));
          this.form.patchValue({
            code: cat.code,
            libelle: cat.libelle,
            description: cat.description ?? '',
            salaireBase: cat.salaireBase,
            regimeIpres: cat.regimeIpres,
            tauxAtMp: cat.tauxAtMp ?? null,
          });
          this.categorie = cat;
          this.preparationVersion = false;
          // 1g (C2) : salaire masqué par le serveur → champ désactivé, donc absent de `form.value` :
          // le serveur conserve la valeur en base (une valeur envoyée sans SALAIRES serait refusée en 403).
          this.salaireMasque = estMasque(cat, 'salaireBase');
          this.verrouillerRemuneration(true);
          this.loading = false;
        },
        error: () => {
          this.toastr.error('Catégorie introuvable.');
          this.loading = false;
          this.router.navigate(['/admin/rh/paie/grille-salariale']);
        },
      });
  }

  soumettre(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toastr.warning('Veuillez corriger les champs en erreur.');
      return;
    }
    this.erreurServeur = '';
    this.saving = true;
    let obs;
    if (this.editingId) {
      // La rémunération n'est jamais envoyée au PUT : elle ne change que par une version datée.
      const payload = { ...this.form.getRawValue(), version: this.categorie?.version } as Partial<CategorieProfessionnelle>;
      delete payload.salaireBase;
      delete payload.primes;
      delete payload.indemnites;
      obs = this.grilleService.modifier(this.editingId, payload as CategorieProfessionnelle);
    } else {
      const payload = { ...this.form.getRawValue(), dateEffet: premierDuMois(this.versionForm.value.mois) };
      obs = this.grilleService.creer(payload as CategorieProfessionnelle);
    }

    obs.pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.toastr.success(this.editingId ? 'Catégorie mise à jour.' : 'Catégorie créée.');
        this.saving = false;
        this.router.navigate(['/admin/rh/paie/grille-salariale']);
      },
      error: err => {
        this.erreurServeur = messageServeur(err, 'Enregistrement impossible.');
        this.toastr.error(this.erreurServeur);
        this.saving = false;
      },
    });
  }

  /** Ouvre la préparation d'une version : la rémunération en vigueur sert de point de départ. */
  preparerVersion(): void {
    this.preparationVersion = true;
    this.erreurServeur = '';
    this.versionForm.reset({ mois: moisSuivant(), motif: '' });
    this.verrouillerRemuneration(false);
  }

  abandonnerPreparation(): void {
    if (this.editingId) this.charger(this.editingId);
  }

  /** Programme la rémunération saisie à partir du 1er du mois choisi (motif ≥ 10 caractères). */
  programmerVersion(): void {
    if (!this.editingId) return;
    const motif = (this.versionForm.value.motif ?? '').trim();
    if (this.versionForm.invalid || motif.length < 10 || this.remunerationInvalide()) {
      this.form.markAllAsTouched();
      this.versionForm.markAllAsTouched();
      this.toastr.warning('Date d\'effet, rémunération et motif (10 caractères au moins) sont requis.');
      return;
    }
    const v = this.form.getRawValue();
    this.saving = true;
    this.erreurServeur = '';
    this.grilleService.programmerVersion(this.editingId, {
      dateEffet: premierDuMois(this.versionForm.value.mois),
      salaireBase: v.salaireBase,
      primes: v.primes,
      indemnites: v.indemnites,
      motif,
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.toastr.success('Version programmée.');
        this.saving = false;
        this.charger(this.editingId as string);
      },
      error: err => {
        this.erreurServeur = messageServeur(err, 'Programmation impossible.');
        this.saving = false;
      },
    });
  }

  /** Une version future, non annulée, s'annule (VALIDATION) ; une version en vigueur, jamais. */
  versionAnnulable(v: VersionGrille): boolean {
    return this.peutAnnulerVersion && !v.annulee && v.dateEffet > aujourdhuiIso();
  }

  annulerVersion(v: VersionGrille): void {
    if (!this.editingId) return;
    const id = this.editingId;
    this.dialog
      .open<DesactivationDialogComponent, unknown, DesactivationDialogResult | null>(DesactivationDialogComponent, {
        width: '480px',
        data: {
          titre: `Annuler la version ${v.numero}`,
          libelle: `Rémunération prévue au ${formaterDate(v.dateEffet)}`,
          consequences: ['Elle ne s\'appliquera pas ; la version reste visible, marquée annulée.'],
          action: 'Annuler la version',
        },
      })
      .afterClosed()
      .subscribe(res => {
        if (!res) return;
        this.grilleService.annulerVersion(id, v.numero, res.motif).pipe(takeUntil(this.destroy$)).subscribe({
          next: () => {
            this.toastr.success('Version annulée.');
            this.charger(id);
          },
          error: err => this.toastr.error(messageServeur(err, 'Annulation impossible.')),
        });
      });
  }

  /** Date d'effet à venir (pour distinguer une version programmée d'une version remplacée). */
  versionAnnulableDate(v: VersionGrille): boolean {
    return v.dateEffet > aujourdhuiIso();
  }

  trackByNumero(_: number, v: VersionGrille): number {
    return v.numero;
  }

  /** Versions de la plus récente à la plus ancienne. */
  get versionsTriees(): VersionGrille[] {
    return [...(this.categorie?.versions ?? [])].sort((a, b) => b.numero - a.numero);
  }

  formaterDate(iso: string | undefined): string {
    return formaterDate(iso);
  }

  formaterFCFA(n: number | undefined): string {
    return new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0)) + ' FCFA';
  }

  private remunerationInvalide(): boolean {
    return ['salaireBase', 'primes', 'indemnites'].some(c => this.form.get(c)?.invalid);
  }

  /** Lecture seule de la rémunération hors préparation d'une version (et toujours si elle est masquée). */
  private verrouillerRemuneration(verrou: boolean): void {
    for (const nom of ['salaireBase', 'primes', 'indemnites']) {
      const c = this.form.get(nom);
      if (!c) continue;
      if (verrou || this.salaireMasque) c.disable();
      else c.enable();
    }
  }

  annuler(): void {
    this.router.navigate(['/admin/rh/paie/grille-salariale']);
  }

  champInvalide(nom: string): boolean {
    const c = this.form.get(nom);
    return !!c && c.invalid && (c.dirty || c.touched);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}

function aujourdhuiIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function moisCourant(): string {
  return aujourdhuiIso().slice(0, 7);
}

function moisSuivant(): string {
  const d = new Date();
  const m = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
}

/** `yyyy-MM` → `yyyy-MM-01` (une version prend toujours effet le 1er d'un mois). */
export function premierDuMois(mois: string): string {
  return `${mois}-01`;
}

function formaterDate(iso: string | undefined): string {
  if (!iso) return '';
  const [a, m, j] = iso.slice(0, 10).split('-');
  return `${j}/${m}/${a}`;
}

function messageServeur(err: unknown, repli: string): string {
  const e = err as { error?: { message?: string } };
  return e?.error?.message || repli;
}
