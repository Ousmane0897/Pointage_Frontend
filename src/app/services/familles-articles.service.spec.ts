import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { FamillesArticlesService } from './familles-articles.service';
import { ParametresService } from './parametres.service';
import { ListeChoix } from '../models/parametres.model';

describe('FamillesArticlesService', () => {
  let parametres: jest.Mocked<ParametresService>;

  function service(): FamillesArticlesService {
    TestBed.configureTestingModule({ providers: [{ provide: ParametresService, useValue: parametres }] });
    return TestBed.inject(FamillesArticlesService);
  }

  beforeEach(() => {
    parametres = creerEspion('ParametresService', ['liste']);
  });

  it('lit la liste stock.famillesArticles, sans les éléments clôturés, dans l\'ordre', done => {
    parametres.liste.mockReturnValue(of({
      id: 'stock.famillesArticles', libelle: 'Familles', module: 'stock', attributs: [],
      elements: [
        { code: 'MATERIEL', libelle: 'Matériel', ordre: 60, statut: 'PROPOSE' },
        { code: 'VIEILLE', libelle: 'Ancienne', ordre: 5, statut: 'CLOTURE' },
        { code: 'EMBALLAGES', libelle: 'Emballages', ordre: 20, statut: 'PROPOSE' },
      ],
    } as unknown as ListeChoix));
    service().familles().subscribe(f => {
      expect(parametres.liste).toHaveBeenCalledWith('stock.famillesArticles');
      expect(f.map(x => x.code)).toEqual(['EMBALLAGES', 'MATERIEL']);
      done();
    });
  });

  it('se replie sur les 6 familles du CDC si la liste est illisible', done => {
    parametres.liste.mockReturnValue(throwError(() => new Error('403')));
    service().familles().subscribe(f => {
      expect(f).toHaveLength(6);
      expect(f[0]).toEqual({ code: 'MATIERES_PREMIERES', libelle: 'Matières premières' });
      done();
    });
  });
});
