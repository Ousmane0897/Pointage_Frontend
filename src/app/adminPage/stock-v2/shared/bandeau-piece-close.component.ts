import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';

import { AbandonPiece, AnnulationPiece } from '../../../models/stock-v2-workflow.model';

/**
 * Bandeau d'une pièce de stock close (refonte V3, lot 1 / 1b) : annulée (qui, quand, motif) ou
 * abandonnée (qui, quand). N'affiche rien si la pièce n'est ni l'une ni l'autre.
 */
@Component({
  selector: 'app-bandeau-piece-close',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (annulation) {
      <div class="bg-rose-50 border border-rose-200 rounded-xl p-4 mb-6 flex items-start gap-3" data-testid="bandeau-annulation">
        <lucide-icon name="CircleX" [size]="18" class="text-rose-600 mt-0.5"></lucide-icon>
        <div>
          <p class="text-sm font-semibold text-rose-800">
            Pièce annulée
            @if (annulation.le) { le {{ annulation.le | date:'dd/MM/yyyy à HH:mm' }} }
            @if (annulation.par?.nom) { par {{ annulation.par?.nom }} }
          </p>
          <p class="text-sm text-rose-700">Motif : {{ annulation.motif }}</p>
          <p class="text-xs text-rose-600 mt-1">Les mouvements de stock ont été contre-passés ; la pièce reste consultable.</p>
        </div>
      </div>
    } @else if (abandon) {
      <div class="bg-zinc-50 border border-zinc-200 rounded-xl p-4 mb-6 flex items-start gap-3" data-testid="bandeau-abandon">
        <lucide-icon name="ArchiveX" [size]="18" class="text-zinc-500 mt-0.5"></lucide-icon>
        <p class="text-sm text-zinc-700">
          Brouillon abandonné
          @if (abandon.le) { le {{ abandon.le | date:'dd/MM/yyyy à HH:mm' }} }
          @if (abandon.par?.nom) { par {{ abandon.par?.nom }} }
          — il n'a jamais mouvementé le stock.
        </p>
      </div>
    }
  `,
})
export class BandeauPieceCloseComponent {
  @Input() annulation?: AnnulationPiece | null;
  @Input() abandon?: AbandonPiece | null;
}
