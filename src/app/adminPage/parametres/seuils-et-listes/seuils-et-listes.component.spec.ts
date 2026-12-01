import { creerEspion } from '../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../lucide-icons';
import { SeuilsEtListesComponent } from './seuils-et-listes.component';
import { ParametresService } from '../../../services/parametres.service';
import { DefinitionParametre, ListeChoix, VersionParametre } from '../../../models/parametres.model';

const DORMANCE: DefinitionParametre = {
  cle: 'stock.tableauBord.dormance', libelle: 'Stock dormant : sans mouvement depuis', module: 'stock', type: 'DUREE',
  unite: null, min: null, max: null, valeurParDefaut: 'P6M', valeursPermises: [], dateReference: 'date du jour',
  premierDuMois: false, editableDansSeuils: true, ecranModule: null, droitSaisie: 'parametres.seuils',
};
const DERIVE: DefinitionParametre = {
  ...DORMANCE, cle: 'stock.valorisation.seuilDerivePct', libelle: 'Dérive des coûts', type: 'DECIMAL', unite: '%',
  min: 0, max: 1000, valeurParDefaut: 20,
};
const BAREME: DefinitionParametre = {
  ...DORMANCE, cle: 'stock.test.bareme', libelle: 'Barème composite', type: 'BAREME', editableDansSeuils: false,
  ecranModule: '/admin/stock-v2/valorisation-financiere/cout-unitaire',
};

function version(partiel: Partial<VersionParametre>): VersionParametre {
  return {
    id: 'v', cle: DORMANCE.cle, valeur: 'P6M', dateEffet: '2000-01-01', saisiPar: 'migration', saisiParNom: 'migration',
    saisiLe: null, motif: 'Reprise', origine: 'MIGRATION', statut: 'EN_VIGUEUR', annulation: null, ...partiel,
  };
}

describe('SeuilsEtListesComponent', () => {
  let fixture: ComponentFixture<SeuilsEtListesComponent>;
  let service: jest.Mocked<ParametresService>;

  const listes: ListeChoix[] = [{
    id: 'entreprise.modesPaiement', libelle: 'Modes de paiement', module: 'entreprise', attributs: [],
    elements: [{
      id: 'e1', liste: 'entreprise.modesPaiement', code: 'WAVE', libelle: 'Wave', ordre: 10, dateDebut: '2000-01-01',
      dateFin: null, attributs: {}, statut: 'PROPOSE', motifCloture: null,
    }],
  }];

  beforeEach(async () => {
    service = creerEspion<ParametresService>('ParametresService',
      ['catalogue', 'valeursA', 'versions', 'listes', 'programmer', 'annuler', 'ajouterElement', 'cloturerElement']);
    service.catalogue.mockReturnValue(of([DORMANCE, DERIVE, BAREME]));
    service.valeursA.mockReturnValue(of({ [DORMANCE.cle]: 'P6M', [DERIVE.cle]: 20, [BAREME.cle]: [] }));
    service.versions.mockImplementation((cle: string) => of(cle === DORMANCE.cle
      ? [version({}), version({ id: 'f', valeur: 'P90D', dateEffet: '2099-01-01', statut: 'FUTURE', origine: 'PROPOSITION_CDC', motif: 'CDC §13.4' })]
      : []));
    service.listes.mockImplementation((module: string) => of(module === 'entreprise' ? listes : []));

    await TestBed.configureTestingModule({
      imports: [SeuilsEtListesComponent],
      providers: [
        LucideIconsProvider,
        provideRouter([]),
        { provide: ParametresService, useValue: service },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error', 'warning']) },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SeuilsEtListesComponent);
    fixture.detectChanges();
  });

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('affiche les règles du module Stock avec leur valeur en vigueur', () => {
    expect(service.catalogue).toHaveBeenCalledWith('stock');
    const dormance = el().querySelector(`[data-testid="parametre-${DORMANCE.cle}"]`) as HTMLElement;
    expect(dormance.querySelector('[data-testid="parametre-valeur"]')?.textContent).toContain('6 mois');
    const derive = el().querySelector(`[data-testid="parametre-${DERIVE.cle}"]`) as HTMLElement;
    expect(derive.querySelector('[data-testid="parametre-valeur"]')?.textContent).toContain('20 %');
  });

  it('signale une valeur future proposée par le CDC, annulable', () => {
    const dormance = el().querySelector(`[data-testid="parametre-${DORMANCE.cle}"]`) as HTMLElement;
    const future = dormance.querySelector('[data-testid="parametre-future"]') as HTMLElement;
    expect(future.textContent).toContain('90 jours');
    expect(future.textContent).toContain('01/01/2099');
    expect(future.querySelector('[data-testid="parametre-proposee"]')?.textContent).toContain('proposée (CDC §13.4), à confirmer');
    expect(future.querySelector('[data-testid="parametre-annuler-future"]')).not.toBeNull();
  });

  it('un composite renvoie à son écran de module au lieu de « Programmer »', () => {
    const bareme = el().querySelector(`[data-testid="parametre-${BAREME.cle}"]`) as HTMLElement;
    expect(bareme.querySelector('[data-testid="parametre-programmer"]')).toBeNull();
    expect(bareme.querySelector('a')?.getAttribute('href')).toContain('/admin/stock-v2/valorisation-financiere/cout-unitaire');
  });

  it('« Programmer » ouvre le panneau latéral', () => {
    (el().querySelector(`[data-testid="parametre-${DERIVE.cle}"] [data-testid="parametre-programmer"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="panneau-programmation"]')).not.toBeNull();
  });

  it('onglet Listes : éléments de la liste choisie', () => {
    (el().querySelector('[data-testid="seuils-onglet-listes"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(service.listes).toHaveBeenCalledWith('entreprise');
    expect(el().querySelector('[data-testid="liste-element-WAVE"]')?.textContent).toContain('Wave');
  });
});
