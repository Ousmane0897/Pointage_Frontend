import { creerEspion } from '../../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { LucideIconsProvider } from '../../../../lucide-icons';
import { PanneauProgrammationComponent, aujourdhuiIso } from './panneau-programmation.component';
import { ParametresService } from '../../../../services/parametres.service';
import { DefinitionParametre, VersionParametre } from '../../../../models/parametres.model';

const DORMANCE: DefinitionParametre = {
  cle: 'stock.tableauBord.dormance', libelle: 'Stock dormant', module: 'stock', type: 'DUREE', unite: null,
  min: null, max: null, valeurParDefaut: 'P6M', valeursPermises: [], dateReference: 'date du jour',
  premierDuMois: false, editableDansSeuils: true, ecranModule: null, droitSaisie: 'parametres.seuils',
};
const SEUIL: DefinitionParametre = { ...DORMANCE, cle: 'stock.valorisation.seuilDerivePct', type: 'DECIMAL', unite: '%', min: 0, max: 100 };

describe('PanneauProgrammationComponent', () => {
  let fixture: ComponentFixture<PanneauProgrammationComponent>;
  let composant: PanneauProgrammationComponent;
  let service: jest.Mocked<ParametresService>;

  beforeEach(async () => {
    service = creerEspion<ParametresService>('ParametresService', ['programmer', 'annuler']);
    await TestBed.configureTestingModule({
      imports: [PanneauProgrammationComponent],
      providers: [LucideIconsProvider, { provide: ParametresService, useValue: service }],
    }).compileComponents();
    fixture = TestBed.createComponent(PanneauProgrammationComponent);
    composant = fixture.componentInstance;
  });

  function ouvrir(definition: DefinitionParametre, version: VersionParametre | null = null): void {
    composant.definition = definition;
    composant.versionAAnnuler = version;
    composant.ngOnChanges();
    fixture.detectChanges();
  }

  it('programme une durée au format ISO avec date et motif', () => {
    service.programmer.mockReturnValue(of({ statut: 'FUTURE' } as VersionParametre));
    const enregistre = jest.fn();
    composant.enregistre.subscribe(enregistre);
    ouvrir(DORMANCE);

    composant.form.patchValue({ valeur: 90, uniteDuree: 'D', dateEffet: '2099-01-01', motif: 'Alignement sur le CDC' });
    composant.enregistrer();

    expect(service.programmer).toHaveBeenCalledWith(DORMANCE.cle,
      { valeur: 'P90D', dateEffet: '2099-01-01', motif: 'Alignement sur le CDC' });
    expect(enregistre).toHaveBeenCalled();
  });

  it('refuse une date passée et un motif trop court sans appeler le serveur', () => {
    ouvrir(SEUIL);
    composant.form.patchValue({ valeur: 25, dateEffet: '2000-01-01', motif: 'Motif assez long' });
    composant.enregistrer();
    expect(composant.erreur).toContain('passée');

    composant.form.patchValue({ dateEffet: aujourdhuiIso(), motif: 'court' });
    composant.enregistrer();
    expect(service.programmer).not.toHaveBeenCalled();
  });

  it('borne la valeur au catalogue', () => {
    ouvrir(SEUIL);
    composant.form.patchValue({ valeur: 150, dateEffet: aujourdhuiIso(), motif: 'Motif assez long' });
    composant.enregistrer();
    expect(service.programmer).not.toHaveBeenCalled();
    expect(composant.form.controls.valeur.hasError('max')).toBe(true);
  });

  it('affiche le refus du serveur (422)', () => {
    service.programmer.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 422, error: { error: 'DATE_EFFET_PASSEE', message: 'Date d\'effet passée : 2026-01-01.' },
    })));
    ouvrir(SEUIL);
    composant.form.patchValue({ valeur: 25, dateEffet: aujourdhuiIso(), motif: 'Motif assez long' });
    composant.enregistrer();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="panneau-erreur"]')?.textContent)
      .toContain('Date d\'effet passée');
  });

  it('annule une version future avec son motif', () => {
    service.annuler.mockReturnValue(of({ statut: 'ANNULEE' } as VersionParametre));
    ouvrir(SEUIL, { id: 'v9', valeur: 25, dateEffet: '2099-01-01' } as VersionParametre);
    composant.form.patchValue({ motif: 'Décision reportée par la Direction' });
    composant.enregistrer();
    expect(service.annuler).toHaveBeenCalledWith('v9', 'Décision reportée par la Direction');
  });

  it('Échap ferme le panneau', () => {
    const fermer = jest.fn();
    composant.fermer.subscribe(fermer);
    ouvrir(SEUIL);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fermer).toHaveBeenCalled();
  });
});
