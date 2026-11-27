import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  Output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';

import { ParametresService } from '../../../../services/parametres.service';
import { DefinitionParametre, VersionParametre } from '../../../../models/parametres.model';

type UniteDuree = 'D' | 'M' | 'Y';

/** Motif minimal exigé par le serveur (ParametreService.MOTIF_MIN). */
export const MOTIF_MIN = 10;

/** Date du jour en heure de Dakar (UTC+0 toute l'année), au format yyyy-MM-dd. */
export function aujourdhuiIso(maintenant: Date = new Date()): string {
  return maintenant.toISOString().substring(0, 10);
}

/**
 * Panneau latéral « Programmer une valeur » ou « Annuler une version future » (lot 1 / 1c, D7).
 *
 * La date d'effet commence aujourd'hui (le 1er du mois en cours au plus tôt pour la paie, que le
 * serveur accepte seulement si aucun bulletin du mois n'est validé) ; le serveur reste juge et
 * son refus (422 `DATE_EFFET_PASSEE`, `PARAMETRE_INVALIDE`) est affiché tel quel. Échap ferme.
 */
@Component({
  selector: 'app-panneau-programmation',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  templateUrl: './panneau-programmation.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PanneauProgrammationComponent implements OnChanges {

  /** Clé à programmer ; avec `versionAAnnuler`, le panneau annule cette version. */
  @Input({ required: true }) definition!: DefinitionParametre;
  @Input() versionAAnnuler: VersionParametre | null = null;
  @Output() fermer = new EventEmitter<void>();
  @Output() enregistre = new EventEmitter<VersionParametre>();

  readonly MOTIF_MIN = MOTIF_MIN;
  readonly UNITES: { code: UniteDuree; libelle: string }[] = [
    { code: 'D', libelle: 'jours' },
    { code: 'M', libelle: 'mois' },
    { code: 'Y', libelle: 'ans' },
  ];

  form = new FormGroup({
    valeur: new FormControl<string | number | boolean | null>(null),
    uniteDuree: new FormControl<UniteDuree>('M', { nonNullable: true }),
    dateEffet: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    motif: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(MOTIF_MIN)],
    }),
  });

  envoi = false;
  erreur: string | null = null;

  constructor(private parametres: ParametresService, private cdr: ChangeDetectorRef) {}

  get annulation(): boolean {
    return this.versionAAnnuler !== null;
  }

  /** Borne basse du sélecteur de date (aujourd'hui ; 1er du mois en cours pour la paie). */
  get dateMin(): string {
    const jour = aujourdhuiIso();
    return this.definition?.premierDuMois ? `${jour.substring(0, 7)}-01` : jour;
  }

  ngOnChanges(): void {
    this.erreur = null;
    const valeur = this.form.controls.valeur;
    valeur.clearValidators();
    if (!this.annulation) {
      valeur.addValidators(Validators.required);
      if (this.definition.min !== null) valeur.addValidators(Validators.min(this.definition.min));
      if (this.definition.max !== null) valeur.addValidators(Validators.max(this.definition.max));
    }
    this.form.reset({
      valeur: this.definition.type === 'BOOLEEN' ? false : null,
      uniteDuree: 'M',
      dateEffet: this.definition.premierDuMois ? this.premierDuMoisSuivant() : aujourdhuiIso(),
      motif: '',
    });
    this.form.controls.dateEffet[this.annulation ? 'disable' : 'enable']();
  }

  @HostListener('document:keydown.escape')
  surEchap(): void {
    this.fermer.emit();
  }

  enregistrer(): void {
    this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    if (this.annulation) {
      if (this.form.controls.motif.invalid) return;
      this.envoyer(this.parametres.annuler((this.versionAAnnuler as VersionParametre).id, v.motif.trim()));
      return;
    }
    if (this.form.invalid) return;
    if (v.dateEffet < this.dateMin) {
      this.erreur = "La date d'effet ne peut pas être passée.";
      return;
    }
    this.envoyer(this.parametres.programmer(this.definition.cle, {
      valeur: this.valeurPourApi(v.valeur, v.uniteDuree),
      dateEffet: v.dateEffet,
      motif: v.motif.trim(),
    }));
  }

  private envoyer(requete: ReturnType<ParametresService['annuler']>): void {
    this.envoi = true;
    this.erreur = null;
    requete.subscribe({
      next: version => {
        this.envoi = false;
        this.enregistre.emit(version);
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = (e.error as { message?: string } | null)?.message ?? "L'enregistrement a échoué.";
        this.cdr.markForCheck();
      },
    });
  }

  private valeurPourApi(valeur: string | number | boolean | null, unite: UniteDuree): unknown {
    switch (this.definition.type) {
      case 'DUREE': return `P${Number(valeur)}${unite}`;
      case 'ENTIER':
      case 'DECIMAL': return Number(valeur);
      case 'BOOLEEN': return valeur === true || valeur === 'true';
      default: return typeof valeur === 'string' ? valeur.trim() : valeur;
    }
  }

  private premierDuMoisSuivant(): string {
    const d = new Date();
    const suivant = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    return aujourdhuiIso(suivant);
  }
}
