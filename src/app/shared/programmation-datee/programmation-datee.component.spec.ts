import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LucideIconsProvider } from '../../lucide-icons';
import {
  ProgrammationDateeComponent,
  aujourdhuiIso,
  champsModifies,
  dateFr,
  groupeProgrammation,
} from './programmation-datee.component';

describe('ProgrammationDateeComponent (paramètres datés, lot 1 / 1c)', () => {
  let fixture: ComponentFixture<ProgrammationDateeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProgrammationDateeComponent],
      providers: [LucideIconsProvider],
    });
    fixture = TestBed.createComponent(ProgrammationDateeComponent);
    fixture.componentInstance.groupe = groupeProgrammation();
  });

  it('date d\'effet à aujourd\'hui par défaut, motif obligatoire de 10 caractères', () => {
    const g = groupeProgrammation();
    expect(g.controls.dateEffet.value).toBe(aujourdhuiIso());
    expect(g.valid).toBeFalse();

    g.controls.motif.setValue('court');
    expect(g.controls.motif.hasError('minlength')).toBeTrue();
    g.controls.motif.setValue('Motif assez long');
    expect(g.valid).toBeTrue();
  });

  it('refuse une date d\'effet passée', () => {
    const g = groupeProgrammation();
    g.controls.motif.setValue('Motif assez long');
    g.controls.dateEffet.setValue('2000-01-01');
    expect(g.controls.dateEffet.hasError('dateEffetPassee')).toBeTrue();
  });

  it('annonce la version déjà programmée, en date française', () => {
    fixture.componentInstance.prochaineDateEffet = '2027-01-01';
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="programmation-prochaine"]')?.textContent).toContain('01/01/2027');
    expect((el.querySelector('[data-testid="programmation-date-effet"]') as HTMLInputElement).min)
      .toBe(aujourdhuiIso());
  });

  it('ne garde que les champs modifiés (listes comparées par valeur)', () => {
    const initial = { a: 15, b: 60, ids: ['x'] };
    expect(champsModifies({ a: 20, b: 60, ids: ['x'] }, initial)).toEqual({ a: 20 });
    expect(champsModifies({ a: 15, b: 60, ids: ['x', 'y'] }, initial)).toEqual({ ids: ['x', 'y'] });
    expect(champsModifies({ a: 15, b: 60, ids: ['x'] }, initial)).toEqual({});
    expect(champsModifies({ a: 1 }, null)).toEqual({ a: 1 });
  });

  it('sans version programmée, rien n\'est annoncé', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="programmation-prochaine"]')).toBeNull();
    expect(dateFr(null)).toBe('');
  });
});
