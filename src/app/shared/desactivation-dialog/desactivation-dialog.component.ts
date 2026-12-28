import { ChangeDetectionStrategy, Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule } from 'lucide-angular';

/**
 * Désactivation motivée d'un élément de référentiel (lot 1 / 1e) : article, catégorie,
 * matière première, format, produit phyto, magasin, unité de matériel (réforme).
 *
 * Remplace la suppression : rien n'est effacé, l'élément sort des listes de choix et peut être
 * réactivé. Le motif est obligatoire (`MOTIF_DESACTIVATION_MIN` caractères, même règle que le
 * serveur). Renvoie `{ motif }` ou `null` si l'utilisateur renonce.
 */
export interface DesactivationDialogData {
  /** Ex. « Désactiver l'article », « Réformer l'unité ». */
  titre: string;
  /** Code et libellé de l'élément, affichés tels quels. */
  libelle?: string | null;
  /** Conséquences annoncées (une ligne chacune). */
  consequences?: string[];
  /** Libellé du bouton de confirmation (défaut : « Désactiver »). */
  action?: string;
  /** Dernière ligne (défaut : rien n'est supprimé, l'élément peut être réactivé). */
  rappel?: string;
}

export interface DesactivationDialogResult {
  motif: string;
}

/** Longueur minimale du motif, espaces de bord exclus : le serveur applique la même règle (400). */
export const MOTIF_DESACTIVATION_MIN = 10;

/**
 * Message à afficher pour un refus du serveur : 409 `ARTICLE_UTILISE` (stock ou extensions
 * actives, détail dans le message), 409 d'état, 400 de motif.
 */
export function messageRefusDesactivation(err: unknown, repli = 'Désactivation impossible.'): string {
  const e = err as HttpErrorResponse;
  const message = (e?.error as { message?: string } | null)?.message;
  return message && typeof message === 'string' ? message : repli;
}

@Component({
  selector: 'app-desactivation-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="flex items-center gap-2 text-lg font-semibold text-slate-900">
      <lucide-icon name="Archive" class="h-5 w-5 text-amber-600"></lucide-icon>
      {{ data.titre }}
    </h2>
    <div mat-dialog-content class="space-y-3 pt-2">
      @if (data.libelle) {
        <div class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">{{ data.libelle }}</div>
      }
      <ul class="space-y-1.5 text-sm text-slate-600">
        @for (c of data.consequences ?? []; track c) {
          <li class="flex items-start gap-2">
            <lucide-icon name="Info" class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"></lucide-icon>
            <span>{{ c }}</span>
          </li>
        }
        <li class="flex items-start gap-2">
          <lucide-icon name="Undo2" class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"></lucide-icon>
          <span>{{ data.rappel ?? RAPPEL_DEFAUT }}</span>
        </li>
      </ul>
      <div>
        <label for="desactivation-motif" class="mb-1 block text-sm font-medium text-slate-700">
          Motif <span class="text-red-500">*</span>
        </label>
        <textarea id="desactivation-motif" data-testid="desactivation-motif" [formControl]="motifCtrl" rows="3"
                  placeholder="Expliquez pourquoi…"
                  class="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"></textarea>
        @if (motifCtrl.touched && motifCtrl.invalid) {
          <p data-testid="desactivation-motif-erreur" class="mt-1 text-xs text-red-600">
            Le motif est obligatoire ({{ MOTIF_MIN }} caractères minimum).
          </p>
        }
      </div>
    </div>
    <div mat-dialog-actions class="justify-end gap-2">
      <button data-testid="desactivation-retour" type="button" (click)="fermer()"
              class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
        Retour
      </button>
      <button data-testid="desactivation-confirmer" type="button" (click)="confirmer()" [disabled]="motifCtrl.invalid"
              class="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50">
        <lucide-icon name="Archive" class="h-4 w-4"></lucide-icon>
        {{ data.action ?? 'Désactiver' }}
      </button>
    </div>
  `,
})
export class DesactivationDialogComponent {

  readonly MOTIF_MIN = MOTIF_DESACTIVATION_MIN;
  readonly RAPPEL_DEFAUT = "Rien n'est supprimé : l'historique reste consultable et l'élément peut être réactivé.";

  motifCtrl = new FormControl<string>('', {
    nonNullable: true,
    validators: [
      Validators.required,
      c => ((c.value ?? '') as string).trim().length >= MOTIF_DESACTIVATION_MIN ? null : { motifCourt: true },
    ],
  });

  constructor(
    public dialogRef: MatDialogRef<DesactivationDialogComponent, DesactivationDialogResult | null>,
    @Inject(MAT_DIALOG_DATA) public data: DesactivationDialogData,
  ) {}

  fermer(): void {
    this.dialogRef.close(null);
  }

  confirmer(): void {
    if (this.motifCtrl.invalid) {
      this.motifCtrl.markAsTouched();
      return;
    }
    this.dialogRef.close({ motif: this.motifCtrl.value.trim() });
  }
}
