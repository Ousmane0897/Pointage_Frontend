import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

/** Motif minimal exigé par le serveur (ParametreService.MOTIF_MIN, 10 caractères). */
export const MOTIF_MIN = 10;

/** Date du jour en heure de Dakar (UTC+0 toute l'année), au format yyyy-MM-dd. */
export function aujourdhuiIso(maintenant: Date = new Date()): string {
  return maintenant.toISOString().substring(0, 10);
}

/** Refuse une date d'effet passée (le serveur reste juge : 422 `DATE_EFFET_PASSEE`). */
export function dateEffetNonPassee(): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null =>
    c.value && c.value < aujourdhuiIso() ? { dateEffetPassee: true } : null;
}

export type GroupeProgrammation = FormGroup<{
  dateEffet: FormControl<string>;
  motif: FormControl<string>;
}>;

/** Date d'effet (aujourd'hui par défaut, jamais passée) et motif d'une nouvelle version. */
export function groupeProgrammation(): GroupeProgrammation {
  return new FormGroup({
    dateEffet: new FormControl<string>(aujourdhuiIso(), {
      nonNullable: true,
      validators: [Validators.required, dateEffetNonPassee()],
    }),
    motif: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(MOTIF_MIN)],
    }),
  });
}

/**
 * Champs de `saisie` qui diffèrent de `initial` (comparaison par valeur, JSON pour les listes).
 * Un écran de module n'envoie que ceux-là : un champ inchangé écraserait une autre version
 * programmée à la même date. Sans valeurs initiales, tout est envoyé.
 */
export function champsModifies<T extends object>(saisie: T, initial: Partial<T> | null): Partial<T> {
  if (!initial) return { ...saisie };
  const r: Partial<T> = {};
  (Object.keys(saisie) as (keyof T)[]).forEach(cle => {
    if (JSON.stringify(saisie[cle]) !== JSON.stringify(initial[cle])) r[cle] = saisie[cle];
  });
  return r;
}

/** `yyyy-MM-dd` → `dd/MM/yyyy`, sans passer par un `Date` (décalage de fuseau). */
export function dateFr(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, j] = iso.slice(0, 10).split('-');
  return `${j}/${m}/${a}`;
}

/**
 * Bloc « Date d'effet et motif » des écrans de paramètres de module (lot 1 / 1c, D7) :
 * enregistrer écrit une **nouvelle version datée** au lieu d'écraser la valeur ; une version
 * déjà programmée est annoncée. Réservé au super-admin en attendant le droit
 * `parametres.seuils` (1g) : l'écran hôte masque ce bloc et le bouton pour les autres profils.
 */
@Component({
  selector: 'app-programmation-datee',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 space-y-3"
             [formGroup]="groupe" data-testid="programmation-datee">
      <p *ngIf="prochaineDateEffet" class="text-sm text-indigo-900 flex items-center gap-2"
         data-testid="programmation-prochaine">
        <lucide-icon name="CalendarClock" class="w-4 h-4 shrink-0"></lucide-icon>
        Une nouvelle valeur est déjà programmée au {{ dateFr(prochaineDateEffet) }}
        (à consulter ou annuler dans « Seuils et listes »).
      </p>
      <div class="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <label class="text-sm text-gray-700">
          Date d'effet
          <input type="date" formControlName="dateEffet" [min]="aujourdhui"
                 data-testid="programmation-date-effet"
                 class="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
        </label>
        <label class="text-sm text-gray-700">
          Motif (obligatoire, {{ MOTIF_MIN }} caractères au moins)
          <input type="text" formControlName="motif" maxlength="500"
                 data-testid="programmation-motif"
                 class="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
        </label>
      </div>
      <p *ngIf="groupe.controls.dateEffet.hasError('dateEffetPassee')" class="text-xs text-red-600">
        La date d'effet ne peut pas être passée.
      </p>
      <p class="text-xs text-gray-500">
        Les valeurs actuelles restent appliquées jusqu'à la date d'effet ; les calculs antérieurs
        ne changent pas.
      </p>
    </section>
  `,
})
export class ProgrammationDateeComponent {
  @Input({ required: true }) groupe!: GroupeProgrammation;
  @Input() prochaineDateEffet: string | null | undefined = null;

  readonly MOTIF_MIN = MOTIF_MIN;
  readonly aujourdhui = aujourdhuiIso();
  readonly dateFr = dateFr;
}
