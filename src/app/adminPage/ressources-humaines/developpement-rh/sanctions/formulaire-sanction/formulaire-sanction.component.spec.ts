import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../lucide-icons';
import { FormulaireSanctionComponent } from './formulaire-sanction.component';
import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { ReferentielsService } from '../../../../../api/services/referentiels.service';
import { SanctionDto } from '../../../../../api/models/sanction-dto';

/**
 * Lot 1 / 1d-2 : une sanction désigne l'employé par l'id de sa fiche ; matricule, nom, prénom
 * et département sont recopiés par le serveur. Envoi en JSON par le client généré.
 */
describe('FormulaireSanctionComponent', () => {
  let api: jest.Mocked<DeveloppementRhService>;

  function configurer(id: string | null): void {
    api = creerEspion<DeveloppementRhService>('DeveloppementRhService', ['createSanction', 'updateSanction', 'getByIdSanction']);
    api.createSanction.mockReturnValue(of({ id: 's1' }));
    api.updateSanction.mockReturnValue(of({ id: 's1' }));
    api.getByIdSanction.mockReturnValue(of({
      id: 's1', employeId: 'fiche-1', nom: 'Diop', prenom: 'Moussa', type: 'BLAME',
      motif: 'Retards répétés sur le site', dateFaits: '2026-12-01', dateSanction: '2026-12-05',
    } as SanctionDto));
    const referentiels = creerEspion<ReferentielsService>('ReferentielsService', ['rechercherEmployesReferentiel', 'lireEmployeReferentiel']);
    referentiels.lireEmployeReferentiel.mockReturnValue(of({ id: 'fiche-1', nom: 'Diop', prenom: 'Moussa' }));
    TestBed.configureTestingModule({
      imports: [FormulaireSanctionComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
        { provide: DeveloppementRhService, useValue: api },
        { provide: ReferentielsService, useValue: referentiels },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error', 'warning']) },
      ],
    });
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  }

  it("crée la sanction en JSON avec l'id de la fiche seulement", () => {
    configurer(null);
    const fixture = TestBed.createComponent(FormulaireSanctionComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.patchValue({
      employeId: 'fiche-1', type: 'AVERTISSEMENT', motif: 'Retards répétés sur le site',
      dateFaits: '2026-12-01', dateSanction: '2026-12-05',
    });
    c.enregistrer();

    expect(api.createSanction).toHaveBeenCalledTimes(1);
    const corps = api.createSanction.mock.calls[0][0].body;
    expect(corps.employeId).toBe('fiche-1');
    for (const champ of ['nom', 'prenom', 'matricule', 'departement'] as const) {
      expect(corps[champ]).toBeUndefined();
    }
  });

  it("garde l'employé en modification et l'envoie par son id", () => {
    configurer('s1');
    const fixture = TestBed.createComponent(FormulaireSanctionComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;

    expect(c.form.get('employeId')!.disabled).toBe(true);
    c.enregistrer();
    expect(api.updateSanction).toHaveBeenCalledWith(expect.objectContaining({
      id: 's1', body: expect.objectContaining({ employeId: 'fiche-1' }),
    }));
  });
});
