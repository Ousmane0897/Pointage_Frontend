import { creerEspion } from '../../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../../lucide-icons';
import { FormulaireGrilleComponent } from './formulaire-grille.component';
import { EvaluationService } from '../../../../../../services/evaluation.service';
import { DossierEmployeService } from '../../../../../../services/dossier-employe.service';
import { GrilleEvaluation } from '../../../../../../models/evaluation.model';

/**
 * Correctifs e2e 1d-2 : la modification renvoie la version lue (verrou optimiste) et n'envoie plus
 * l'état « actif » ; le message du serveur (règles, conflit de version) s'affiche sous le formulaire.
 */
describe('FormulaireGrilleComponent', () => {
  let evaluations: jest.Mocked<EvaluationService>;

  const grille: GrilleEvaluation = {
    id: 'g1', titre: 'Annuelle', description: '', postesConcernes: [], departementsConcernes: [], actif: false, version: 3,
    criteres: [
      { code: 'QUAL', libelle: 'Qualité', poids: 60, categorie: 'TECHNIQUE' },
      { code: 'PONC', libelle: 'Ponctualité', poids: 40, categorie: 'COMPORTEMENTAL' },
    ],
  };

  beforeEach(() => {
    evaluations = creerEspion<EvaluationService>('EvaluationService', ['getGrilleById', 'modifierGrille', 'creerGrille']);
    evaluations.getGrilleById.mockReturnValue(of(grille));
    evaluations.modifierGrille.mockReturnValue(of({ ...grille, version: 4 }));
    const dossiers = creerEspion<DossierEmployeService>('DossierEmployeService', ['getPostes', 'getDepartements']);
    dossiers.getPostes.mockReturnValue(of([]));
    dossiers.getDepartements.mockReturnValue(of([]));
    TestBed.configureTestingModule({
      imports: [FormulaireGrilleComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'g1' }) } } },
        { provide: EvaluationService, useValue: evaluations },
        { provide: DossierEmployeService, useValue: dossiers },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error', 'warning']) },
      ],
    });
    jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  function creer() {
    const fixture = TestBed.createComponent(FormulaireGrilleComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('renvoie la version lue et pas l\'état actif ; signale une grille désactivée', () => {
    const fixture = creer();
    expect(fixture.nativeElement.querySelector('[data-testid="grille-etat-inactive"]')).not.toBeNull();
    fixture.componentInstance.enregistrer();
    const envoye = evaluations.modifierGrille.mock.calls[0][1];
    expect(evaluations.modifierGrille.mock.calls[0][0]).toBe('g1');
    expect(envoye.version).toBe(3);
    expect('actif' in envoye).toBe(false);
  });

  it('affiche le conflit de version renvoyé par le serveur', () => {
    evaluations.modifierGrille.mockReturnValue(throwError(() => ({ status: 409, error: { error: 'CONFLIT_VERSION' } })));
    const fixture = creer();
    fixture.componentInstance.enregistrer();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="grille-erreur"]')?.textContent).toContain('modifiée entre-temps');
  });

  it('affiche la règle refusée par le serveur', () => {
    expect(FormulaireGrilleComponent.messageErreur({ status: 400, error: { message: 'Code de critère en double : A' } }))
      .toBe('Code de critère en double : A');
  });
});
