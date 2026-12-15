import { creerEspion } from '../../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../../lucide-icons';
import { ListeGrillesComponent } from './liste-grilles.component';
import { EvaluationService } from '../../../../../../services/evaluation.service';
import { DeveloppementRhService } from '../../../../../../api/services/developpement-rh.service';
import { GrilleEvaluation } from '../../../../../../models/evaluation.model';
import { GrilleEvaluationDto } from '../../../../../../api/models/grille-evaluation-dto';

/**
 * Correctifs e2e 1d-2 : une grille d'évaluation ne se supprime plus. Elle se désactive avec un motif
 * (au moins 10 caractères) et se réactive, par le client généré.
 */
describe('ListeGrillesComponent', () => {
  let api: jest.Mocked<DeveloppementRhService>;
  let evaluations: jest.Mocked<EvaluationService>;

  const active: GrilleEvaluation = {
    id: 'g1', titre: 'Annuelle', postesConcernes: [], departementsConcernes: [], criteres: [], actif: true, version: 0,
  };
  const inactive: GrilleEvaluation = {
    ...active, id: 'g2', titre: 'Ancienne', actif: false, motifDesactivation: 'Remplacée en 2027', desactiveParNom: 'Ndeye Sarr',
  };

  beforeEach(() => {
    evaluations = creerEspion<EvaluationService>('EvaluationService', ['listerGrilles']);
    evaluations.listerGrilles.mockReturnValue(of({ content: [active, inactive], totalElements: 2 }));
    api = creerEspion<DeveloppementRhService>('DeveloppementRhService',
      ['desactiverGrilleEvaluation', 'reactiverGrilleEvaluation']);
    api.desactiverGrilleEvaluation.mockReturnValue(of({ id: 'g1', actif: false } as GrilleEvaluationDto));
    api.reactiverGrilleEvaluation.mockReturnValue(of({ id: 'g2', actif: true } as GrilleEvaluationDto));
    TestBed.configureTestingModule({
      imports: [ListeGrillesComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: EvaluationService, useValue: evaluations },
        { provide: DeveloppementRhService, useValue: api },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    });
  });

  function creer() {
    const fixture = TestBed.createComponent(ListeGrillesComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('propose Désactiver sur une grille active, Réactiver sur une désactivée, sans bouton de suppression', () => {
    const el: HTMLElement = creer().nativeElement;
    const lignes = el.querySelectorAll('[data-testid="grille-ligne"]');
    expect(lignes).toHaveLength(2);
    expect(lignes[0].querySelector('[data-testid="grille-desactiver"]')).not.toBeNull();
    expect(lignes[0].querySelector('[data-testid="grille-reactiver"]')).toBeNull();
    expect(lignes[1].querySelector('[data-testid="grille-reactiver"]')).not.toBeNull();
    expect(lignes[1].querySelector('[data-testid="grille-motif-affiche"]')?.textContent).toContain('Remplacée en 2027');
    expect(el.querySelector('[title="Supprimer"]')).toBeNull();
  });

  it('désactive avec le motif saisi, puis recharge la liste', () => {
    const fixture = creer();
    const c = fixture.componentInstance;
    c.ouvrirDesactivation(active);
    c.motif = 'court';
    expect(c.motifValide).toBe(false);
    c.confirmerDesactivation();
    expect(api.desactiverGrilleEvaluation).not.toHaveBeenCalled();

    c.motif = '  Remplacée par la grille 2027  ';
    c.confirmerDesactivation();
    expect(api.desactiverGrilleEvaluation).toHaveBeenCalledWith({ id: 'g1', body: { motif: 'Remplacée par la grille 2027' } });
    expect(c.enDesactivation).toBeNull();
    expect(evaluations.listerGrilles).toHaveBeenCalledTimes(2);
  });

  it('garde le panneau ouvert et affiche le message du serveur en cas de refus', () => {
    api.desactiverGrilleEvaluation.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Cette grille est déjà désactivée.' } })));
    const fixture = creer();
    const c = fixture.componentInstance;
    c.ouvrirDesactivation(active);
    c.motif = 'Remplacée par la grille 2027';
    c.confirmerDesactivation();
    fixture.detectChanges();
    expect(c.enDesactivation).toBe(active);
    expect(fixture.nativeElement.querySelector('[data-testid="grille-erreur-desactivation"]')?.textContent)
      .toContain('déjà désactivée');
  });

  it('réactive par le client généré', () => {
    const c = creer().componentInstance;
    c.reactiver(inactive);
    expect(api.reactiverGrilleEvaluation).toHaveBeenCalledWith({ id: 'g2' });
    expect(evaluations.listerGrilles).toHaveBeenCalledTimes(2);
  });
});
