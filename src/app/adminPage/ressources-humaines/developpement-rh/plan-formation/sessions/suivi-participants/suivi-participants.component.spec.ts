import { creerEspion } from '../../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../../lucide-icons';
import { SuiviParticipantsComponent } from './suivi-participants.component';
import { DeveloppementRhService } from '../../../../../../api/services/developpement-rh.service';
import { ReferentielsService } from '../../../../../../api/services/referentiels.service';
import { FormationService } from '../../../../../../services/formation.service';
import { ParticipationFormation, SessionFormation } from '../../../../../../models/formation.model';

/**
 * Lot 1 / 1d-2 : les participants se cherchent côté serveur et s'inscrivent un par un sur
 * POST /sessions/{id}/participants (l'ancienne route /inscrire n'existait pas).
 */
describe('SuiviParticipantsComponent', () => {
  let api: jest.Mocked<DeveloppementRhService>;
  let referentiels: jest.Mocked<ReferentielsService>;
  let composant: SuiviParticipantsComponent;

  beforeEach(() => {
    api = creerEspion<DeveloppementRhService>('DeveloppementRhService', ['addParticipantFormation']);
    api.addParticipantFormation.mockReturnValue(of({ id: 'p' }));
    referentiels = creerEspion<ReferentielsService>('ReferentielsService', ['rechercherEmployesReferentiel', 'lireEmployeReferentiel']);
    const formations = creerEspion<FormationService>('FormationService', ['getSessionById', 'getParticipants']);
    formations.getSessionById.mockReturnValue(of({ id: 'sess-1' } as SessionFormation));
    formations.getParticipants.mockReturnValue(of([{ id: 'p0', employeId: 'deja' } as ParticipationFormation]));
    TestBed.configureTestingModule({
      imports: [SuiviParticipantsComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'sess-1' }) } } },
        { provide: DeveloppementRhService, useValue: api },
        { provide: ReferentielsService, useValue: referentiels },
        { provide: FormationService, useValue: formations },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error', 'info']) },
      ],
    });
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(SuiviParticipantsComponent);
    fixture.detectChanges();
    composant = fixture.componentInstance;
  });

  it("ne charge aucune liste d'employés à l'ouverture", () => {
    expect(referentiels.rechercherEmployesReferentiel).not.toHaveBeenCalled();
  });

  it('écarte un employé déjà inscrit ou déjà choisi', () => {
    composant.onEmployeChoisi({ id: 'deja', nom: 'A', prenom: 'B' });
    composant.onEmployeChoisi({ id: 'e1', nom: 'Diop', prenom: 'Moussa' });
    composant.onEmployeChoisi({ id: 'e1', nom: 'Diop', prenom: 'Moussa' });
    expect(composant.aInscrire.map(e => e.id)).toEqual(['e1']);
  });

  it("inscrit chaque employé choisi par l'id de sa fiche", () => {
    composant.onEmployeChoisi({ id: 'e1', nom: 'Diop', prenom: 'Moussa' });
    composant.onEmployeChoisi({ id: 'e2', nom: 'Fall', prenom: 'Awa' });
    composant.inscrireParticipants();
    expect(api.addParticipantFormation.mock.calls.map(c => c[0])).toEqual([
      { sessionId: 'sess-1', body: { employeId: 'e1' } },
      { sessionId: 'sess-1', body: { employeId: 'e2' } },
    ]);
    expect(composant.aInscrire).toEqual([]);
  });
});
