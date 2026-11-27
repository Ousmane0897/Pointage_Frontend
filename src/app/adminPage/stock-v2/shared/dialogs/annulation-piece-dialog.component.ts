import {
  ChangeDetectionStrategy,
  Component,
  Inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { LucideAngularModule } from 'lucide-angular';

/**
 * Annulation d'une pièce de stock validée (bon EFFECTIF, inventaire clôturé) — réservée au
 * super-administrateur (refonte V3, lot 1 / 1b ; remplace la suppression définitive).
 *
 * Rien n'est supprimé : la pièce reste consultable au statut ANNULE, avec l'auteur, la date et le
 * motif, et le serveur passe des mouvements inverses qui rétablissent le stock dans la même
 * opération. Le motif est obligatoire (`MOTIF_ANNULATION_MIN` caractères, même règle que le
 * serveur). Renvoie `{ motif }` ou `null` si l'utilisateur renonce.
 */
export interface AnnulationPieceDialogResult {
  motif: string;
}

export interface AnnulationPieceDialogData {
  /** Ex. « Annuler le bon de sortie », « Annuler l'inventaire ». */
  titre: string;
  /** Numéro ou libellé de la pièce, affiché tel quel. */
  reference?: string | null;
  /** Effet stock annoncé à l'utilisateur (il n'est pas devinable depuis l'écran). */
  effetStock?: string;
  /**
   * Bon d'entrée : le coût unitaire courant (CUMP) n'est pas recalculé en arrière par le serveur.
   * À signaler, sans quoi l'écart de valorisation resterait inexpliqué.
   */
  avertissementCump?: boolean;
}

/** Longueur minimale du motif, espaces de bord exclus — le serveur applique la même règle (400). */
export const MOTIF_ANNULATION_MIN = 10;

@Component({
  selector: 'app-annulation-piece-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="flex items-center gap-2 text-lg font-semibold text-slate-900">
      <lucide-icon name="CircleX" class="h-5 w-5 text-red-600"></lucide-icon>
      {{ data.titre }}
    </h2>
    <div mat-dialog-content class="space-y-3 pt-2">
      <div *ngIf="data.reference"
           class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
        Pièce : <span class="font-mono font-medium text-slate-900">{{ data.reference }}</span>
      </div>

      <ul class="space-y-1.5 text-sm text-slate-600">
        <li *ngIf="data.effetStock" class="flex items-start gap-2">
          <lucide-icon name="Undo2" class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"></lucide-icon>
          <span>{{ data.effetStock }}</span>
        </li>
        <li class="flex items-start gap-2">
          <lucide-icon name="Archive" class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"></lucide-icon>
          <span>La pièce <span class="font-medium text-slate-900">reste consultable</span> au statut « Annulé », avec ses mouvements d'origine et leurs mouvements inverses.</span>
        </li>
        <li *ngIf="data.avertissementCump" class="flex items-start gap-2">
          <lucide-icon name="TriangleAlert" class="mt-0.5 h-4 w-4 shrink-0 text-amber-500"></lucide-icon>
          <span>Le <span class="font-medium text-slate-900">coût unitaire courant du produit n'est pas recalculé</span> en arrière : à vérifier depuis la valorisation financière.</span>
        </li>
        <li class="flex items-start gap-2">
          <lucide-icon name="FileText" class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"></lucide-icon>
          <span>L'annulation est tracée (auteur, date, motif) et ne peut pas être défaite.</span>
        </li>
      </ul>

      <div>
        <label for="annulation-piece-dialog-motifCtrl" class="mb-1 block text-sm font-medium text-slate-700">
          Motif de l'annulation <span class="text-red-500">*</span>
        </label>
        <textarea id="annulation-piece-dialog-motifCtrl" data-testid="annulation-motif" [formControl]="motifCtrl" rows="3"
                  placeholder="Expliquez pourquoi cette pièce est annulée…"
                  class="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"></textarea>
        <p data-testid="annulation-motif-erreur" *ngIf="motifCtrl.touched && motifCtrl.invalid" class="mt-1 text-xs text-red-600">
          Le motif est obligatoire ({{ MOTIF_MIN_LENGTH }} caractères minimum).
        </p>
      </div>
    </div>
    <div mat-dialog-actions class="justify-end gap-2">
      <button data-testid="annulation-retour" type="button" (click)="fermer()"
              class="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
        Retour
      </button>
      <button data-testid="annulation-confirmer" type="button" (click)="confirmer()" [disabled]="motifCtrl.invalid"
              class="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
        <lucide-icon name="CircleX" class="h-4 w-4"></lucide-icon>
        Annuler la pièce
      </button>
    </div>
  `,
})
export class AnnulationPieceDialogComponent {

  readonly MOTIF_MIN_LENGTH = MOTIF_ANNULATION_MIN;

  motifCtrl = new FormControl<string>('', {
    nonNullable: true,
    validators: [
      Validators.required,
      (c) => ((c.value ?? '') as string).trim().length >= MOTIF_ANNULATION_MIN ? null : { motifCourt: true },
    ],
  });

  constructor(
    public dialogRef: MatDialogRef<
      AnnulationPieceDialogComponent,
      AnnulationPieceDialogResult | null
    >,
    @Inject(MAT_DIALOG_DATA) public data: AnnulationPieceDialogData,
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
