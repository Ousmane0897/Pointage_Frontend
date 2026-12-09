import { Component, Input } from '@angular/core';

/**
 * Champs qu'un DTO a masqués pour le compte courant (lot 1 / 1g, B6) : le serveur met la valeur
 * à `null` et liste le nom du champ dans `_masques`. Seul le serveur décide ; le front affiche.
 */
export function estMasque(objet: unknown, champ: string): boolean {
  const masques = (objet as { _masques?: unknown } | null | undefined)?._masques;
  return Array.isArray(masques) && masques.includes(champ);
}

/**
 * Affiche « — masqué » à la place d'une valeur sensible que le compte ne peut pas voir
 * (salaire, prix d'achat…), sinon le contenu projeté :
 *
 * ```html
 * <app-champ-masque [objet]="p" champ="prixUnitaire">{{ p.prixUnitaire | number }} FCFA</app-champ-masque>
 * ```
 */
@Component({
  selector: 'app-champ-masque',
  template: `
    @if (masque) {
      <span class="italic text-slate-400" data-testid="champ-masque"
        title="Valeur réservée : votre profil ne donne pas le droit de la voir.">— masqué</span>
    } @else {
      <ng-content />
    }
  `,
})
export class ChampMasqueComponent {
  @Input() objet: unknown;
  @Input({ required: true }) champ!: string;

  get masque(): boolean {
    return estMasque(this.objet, this.champ);
  }
}
