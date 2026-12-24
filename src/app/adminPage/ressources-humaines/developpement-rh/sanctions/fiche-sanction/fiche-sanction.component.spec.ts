import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../lucide-icons';
import { FicheSanctionComponent } from './fiche-sanction.component';
import { FichiersService } from '../../../../../api/services/fichiers.service';
import { ParametresService } from '../../../../../services/parametres.service';
import { DroitsService } from '../../../../../services/droits.service';
import { SanctionService } from '../../../../../services/sanction.service';
import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { Sanction } from '../../../../../models/sanction.model';
import { SanctionDto } from '../../../../../api/models/sanction-dto';

/**
 * Lot 1 / 1d-2 : le changement de statut passe par le client généré, en PUT sur
 * /api/developpement-rh/sanctions/{id}/statut (l'ancien service envoyait un PATCH, refusé).
 */
describe('FicheSanctionComponent', () => {
  let api: jest.Mocked<DeveloppementRhService>;

  beforeEach(() => {
    const service = creerEspion<SanctionService>('SanctionService', ['getById']);
    service.getById.mockReturnValue(of({
      id: 's1', employeId: 'fiche-1', nom: 'Diop', prenom: 'Moussa', type: 'BLAME', statut: 'CONVOCATION',
      motif: 'Retards répétés sur le site', dateFaits: '2026-12-01', dateSanction: '2026-12-05',
    } as Sanction));
    api = creerEspion<DeveloppementRhService>('DeveloppementRhService', ['changerStatutSanction']);
    api.changerStatutSanction.mockReturnValue(of({ id: 's1', statut: 'ENTRETIEN_PLANIFIE' } as SanctionDto));
    TestBed.configureTestingModule({
      imports: [FicheSanctionComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 's1' }) } } },
        { provide: SanctionService, useValue: service },
        { provide: DeveloppementRhService, useValue: api },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
        // Bloc des pièces jointes (lot 1 / 1i) : liste vide, lecture seule.
        { provide: FichiersService, useValue: { listerFichiers: () => of([]) } },
        { provide: ParametresService, useValue: { valeurs: () => of({}) } },
        { provide: DroitsService, useValue: { peut: () => false } },
      ],
    });
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  it('change le statut par le client généré (PUT) et affiche le nouveau statut', () => {
    const fixture = TestBed.createComponent(FicheSanctionComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;

    expect(c.statutsPossibles).not.toContain('CONVOCATION');
    c.nouveauStatut = 'ENTRETIEN_PLANIFIE';
    c.changerStatut();

    expect(api.changerStatutSanction).toHaveBeenCalledWith({ id: 's1', body: { statut: 'ENTRETIEN_PLANIFIE' } });
    expect(c.sanction?.statut).toBe('ENTRETIEN_PLANIFIE');
    expect(c.nouveauStatut).toBe('');
  });

  it("n'appelle rien sans statut choisi", () => {
    const fixture = TestBed.createComponent(FicheSanctionComponent);
    fixture.detectChanges();
    fixture.componentInstance.changerStatut();
    expect(api.changerStatutSanction).not.toHaveBeenCalled();
  });
});
