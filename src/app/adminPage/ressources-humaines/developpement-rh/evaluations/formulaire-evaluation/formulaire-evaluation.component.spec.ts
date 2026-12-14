import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../lucide-icons';
import { FormulaireEvaluationComponent } from './formulaire-evaluation.component';
import { DeveloppementRhService } from '../../../../../api/services/developpement-rh.service';
import { ReferentielsService } from '../../../../../api/services/referentiels.service';
import { EvaluationService } from '../../../../../services/evaluation.service';
import { EvaluationPeriodique, GrilleEvaluation } from '../../../../../models/evaluation.model';
import { PageResponse } from '../../../../../models/pageResponse.model';

/**
 * Lot 1 / 1d-2 : l'évalué par l'id de sa fiche ; les étapes passent par PUT /auto-evaluer,
 * /evaluer-manager (évaluateur facultatif : vide = fiche du compte connecté) et /valider.
 */
describe('FormulaireEvaluationComponent', () => {
  let api: jest.Mocked<DeveloppementRhService>;
  let composant: FormulaireEvaluationComponent;

  beforeEach(() => {
    api = creerEspion<DeveloppementRhService>('DeveloppementRhService',
      ['createEvaluation', 'autoEvaluerEvaluation', 'evaluerManagerEvaluation', 'validerEvaluation', 'getByIdEvaluation', 'createBesoinFormation']);
    api.createEvaluation.mockReturnValue(of({ id: 'ev1', statut: 'BROUILLON' }));
    api.evaluerManagerEvaluation.mockReturnValue(of({ id: 'ev1', statut: 'EVALUATION_MANAGER' }));
    api.validerEvaluation.mockReturnValue(of({ id: 'ev1', statut: 'VALIDE' }));
    api.createBesoinFormation.mockReturnValue(of({ id: 'b1' }));
    const referentiels = creerEspion<ReferentielsService>('ReferentielsService', ['rechercherEmployesReferentiel', 'lireEmployeReferentiel']);
    referentiels.lireEmployeReferentiel.mockReturnValue(of({ id: 'fiche', nom: 'Diop', prenom: 'Moussa' }));
    const evaluations = creerEspion<EvaluationService>('EvaluationService', ['listerGrilles', 'getGrilleById']);
    evaluations.listerGrilles.mockReturnValue(of({ content: [], totalElements: 0 } as PageResponse<GrilleEvaluation>));
    TestBed.configureTestingModule({
      imports: [FormulaireEvaluationComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
        { provide: DeveloppementRhService, useValue: api },
        { provide: EvaluationService, useValue: evaluations },
        { provide: ReferentielsService, useValue: referentiels },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error', 'warning', 'info']) },
      ],
    });
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(FormulaireEvaluationComponent);
    fixture.detectChanges();
    composant = fixture.componentInstance;
  });

  it("crée l'évaluation avec l'id de la fiche, sans identité", () => {
    composant.createForm.patchValue({ employeId: 'fiche-1', grilleId: 'g1', periode: '2026', typeNotation: 'NUMERIQUE' });
    composant.creerEvaluation();
    expect(api.createEvaluation).toHaveBeenCalledWith({ body: {
      employeId: 'fiche-1', grilleId: 'g1', periode: '2026', typeNotation: 'NUMERIQUE',
    } });
  });

  it("laisse le serveur choisir l'évaluateur quand le champ est vide", () => {
    composant.evaluationId = 'ev1';
    composant.soumettreEvaluationManager();
    const corps = api.evaluerManagerEvaluation.mock.calls[0][0].body;
    expect(corps.evaluateurId).toBeUndefined();
  });

  it("envoie l'évaluateur choisi par l'id de sa fiche", () => {
    composant.evaluationId = 'ev1';
    composant.managerEvalForm.patchValue({ evaluateurId: 'fiche-chef' });
    composant.soumettreEvaluationManager();
    expect(api.evaluerManagerEvaluation.mock.calls[0][0]).toEqual(expect.objectContaining({
      id: 'ev1', body: expect.objectContaining({ evaluateurId: 'fiche-chef' }),
    }));
  });

  it('valide sans nommer le validateur (pris du jeton)', () => {
    composant.evaluationId = 'ev1';
    composant.validerEvaluation();
    expect(api.validerEvaluation).toHaveBeenCalledWith({ id: 'ev1', body: {} });
  });

  it("génère le besoin de formation avec l'id de la fiche seulement", () => {
    composant.evaluation = { id: 'ev1', employeId: 'fiche-1', nom: 'Diop', periode: '2026' } as EvaluationPeriodique;
    composant.managerNotes.push(composant['fb'].group({ critereLibelle: ['Ponctualité'], note: [2] }));
    composant.genererBesoinFormation();
    const corps = api.createBesoinFormation.mock.calls[0][0].body;
    expect(corps.employeId).toBe('fiche-1');
    expect(corps.nom).toBeUndefined();
    expect(corps.source).toBe('EVALUATION');
  });
});
