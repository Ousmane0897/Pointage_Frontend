import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FinalPage1Component } from './final-page1.component';

describe('FinalPage1Component', () => {
  let component: FinalPage1Component;
  let fixture: ComponentFixture<FinalPage1Component>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FinalPage1Component],
    }).compileComponents();

    fixture = TestBed.createComponent(FinalPage1Component);
    component = fixture.componentInstance;
  });

  afterEach(() => history.replaceState(null, ''));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('affiche le prénom transmis par la confirmation du pointage (aucun appel réseau)', () => {
    history.replaceState({ pointage: { prenom: 'Moussa', heureArrive: '09:00' } }, '');
    component.ngOnInit();
    fixture.detectChanges();
    expect(component.pointage?.prenom).toBe('Moussa');
    expect(fixture.nativeElement.textContent).toContain('Moussa');
  });

  it('reste affichable sans état de navigation (rechargement de la page)', () => {
    history.replaceState(null, '');
    component.ngOnInit();
    expect(component.pointage).toBeNull();
    expect(() => fixture.detectChanges()).not.toThrow();
  });
});
