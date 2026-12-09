import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ChampMasqueComponent, estMasque } from './champ-masque.component';

@Component({
  imports: [ChampMasqueComponent],
  template: `<app-champ-masque [objet]="objet" champ="prixUnitaire">{{ objet.prixUnitaire }} FCFA</app-champ-masque>`,
})
class HoteComponent {
  objet: { prixUnitaire: number | null; _masques?: string[] } = { prixUnitaire: 1500 };
}

describe('ChampMasqueComponent', () => {
  function rendre(objet: HoteComponent['objet']): HTMLElement {
    const fixture = TestBed.createComponent(HoteComponent);
    fixture.componentInstance.objet = objet;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('affiche la valeur quand le serveur ne l\'a pas masquée', () => {
    const el = rendre({ prixUnitaire: 1500 });
    expect(el.textContent).toContain('1500 FCFA');
    expect(el.querySelector('[data-testid="champ-masque"]')).toBeNull();
  });

  it('affiche « — masqué » quand le champ figure dans _masques', () => {
    const el = rendre({ prixUnitaire: null, _masques: ['prixUnitaire'] });
    expect(el.querySelector('[data-testid="champ-masque"]')?.textContent).toContain('masqué');
    expect(el.textContent).not.toContain('FCFA');
  });

  it('ne masque pas un autre champ que celui listé', () => {
    const el = rendre({ prixUnitaire: 1500, _masques: ['prixVente'] });
    expect(el.textContent).toContain('1500 FCFA');
  });

  it('estMasque tolère un objet absent ou sans _masques', () => {
    expect(estMasque(null, 'x')).toBe(false);
    expect(estMasque({}, 'x')).toBe(false);
    expect(estMasque({ _masques: ['x'] }, 'x')).toBe(true);
  });
});
