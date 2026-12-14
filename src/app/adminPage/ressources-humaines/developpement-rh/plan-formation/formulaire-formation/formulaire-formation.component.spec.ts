import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../lucide-icons';
import { FormulaireFormationComponent } from './formulaire-formation.component';
import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { ReferentielsService } from '../../../../../api/services/referentiels.service';

/** Lot 1 / 1d-2 : formateur INTERNE = fiche du Personnel (id) ; EXTERNE = nom libre. */
describe('FormulaireFormationComponent', () => {
  let api: jest.Mocked<DeveloppementRhService>;

  beforeEach(() => {
    api = creerEspion<DeveloppementRhService>('DeveloppementRhService', ['createFormation', 'updateFormation', 'getByIdFormation']);
    api.createFormation.mockReturnValue(of({ id: 'f1' }));
    const referentiels = creerEspion<ReferentielsService>('ReferentielsService', ['rechercherEmployesReferentiel', 'lireEmployeReferentiel']);
    referentiels.lireEmployeReferentiel.mockReturnValue(of({ id: 'fiche-9', nom: 'Sarr', prenom: 'Ndeye' }));
    TestBed.configureTestingModule({
      imports: [FormulaireFormationComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
        { provide: DeveloppementRhService, useValue: api },
        { provide: ReferentielsService, useValue: referentiels },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    });
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  function creer(): FormulaireFormationComponent {
    const fixture = TestBed.createComponent(FormulaireFormationComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ titre: 'Sécurité', description: 'Produits', dureeHeures: 4, coutFcfa: 0 });
    return fixture.componentInstance;
  }

  it('exige la fiche du formateur interne', () => {
    const c = creer();
    expect(c.form.valid).toBe(false);
    c.form.patchValue({ formateurEmployeId: 'fiche-9' });
    expect(c.form.valid).toBe(true);
  });

  it("n'envoie que l'id de la fiche pour un formateur interne", () => {
    const c = creer();
    c.form.patchValue({ formateurEmployeId: 'fiche-9', formateurNom: 'Ancien nom' });
    c.enregistrer();
    const corps = api.createFormation.mock.calls[0][0].body;
    expect(corps).toEqual(expect.objectContaining({ typeFormateur: 'INTERNE', formateurEmployeId: 'fiche-9' }));
    expect(corps.formateurNom).toBeUndefined();
  });

  it("envoie le nom libre, sans fiche, pour un formateur externe", () => {
    const c = creer();
    c.form.patchValue({ typeFormateur: 'EXTERNE' });
    expect(c.form.valid).toBe(false);
    c.form.patchValue({ formateurNom: 'Cabinet Sécurité' });
    c.enregistrer();
    const corps = api.createFormation.mock.calls[0][0].body;
    expect(corps).toEqual(expect.objectContaining({ typeFormateur: 'EXTERNE', formateurNom: 'Cabinet Sécurité' }));
    expect(corps.formateurEmployeId).toBeUndefined();
  });
});
