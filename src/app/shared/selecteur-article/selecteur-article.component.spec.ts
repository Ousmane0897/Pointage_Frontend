import { creerEspion } from '../../../testing/espions';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { of } from 'rxjs';

import { SelecteurArticleComponent } from './selecteur-article.component';
import { ReferentielsService } from '../../api/services/referentiels.service';
import { ArticleReferenceDto } from '../../api/models/article-reference-dto';
import { LucideIconsProvider } from '../../lucide-icons';

describe('SelecteurArticleComponent', () => {
  let component: SelecteurArticleComponent;
  let referentiels: jest.Mocked<ReferentielsService>;
  const mp: ArticleReferenceDto = { id: 'a1', code: 'MP-1', libelle: 'Soude', famille: 'MATIERES_PREMIERES', unite: 'KG' };

  beforeEach(() => {
    referentiels = creerEspion('ReferentielsService', ['rechercherArticlesReferentiel', 'lireArticleReferentiel']);
    referentiels.rechercherArticlesReferentiel.mockReturnValue(of({ content: [mp], totalElements: 1 }));
    referentiels.lireArticleReferentiel.mockReturnValue(of(mp));
    TestBed.configureTestingModule({
      imports: [SelecteurArticleComponent],
      providers: [LucideIconsProvider, { provide: ReferentielsService, useValue: referentiels }],
    });
    const fixture = TestBed.createComponent(SelecteurArticleComponent);
    component = fixture.componentInstance;
    component.familles = ['MATIERES_PREMIERES', 'EMBALLAGES'];
    fixture.detectChanges();
  });

  it('cherche les seuls articles actifs des familles admises', fakeAsync(() => {
    component.recherche.setValue('sou');
    tick(300);
    expect(referentiels.rechercherArticlesReferentiel).toHaveBeenCalledWith(expect.objectContaining({
      q: 'sou', famille: ['MATIERES_PREMIERES', 'EMBALLAGES'], actif: true,
    }));
    expect(component.resultats).toEqual([mp]);
  }));

  it("expose l'id et émet l'article choisi", () => {
    const valeurs: (string | null)[] = [];
    const emis: (ArticleReferenceDto | null)[] = [];
    component.registerOnChange(v => valeurs.push(v));
    component.articleSelectionne.subscribe(a => emis.push(a));
    component.selectionner(mp);
    expect(valeurs).toEqual(['a1']);
    expect(emis).toEqual([mp]);
    expect(component.recherche.value).toBe('MP-1 — Soude');
    component.effacer();
    expect(valeurs).toEqual(['a1', null]);
  });

  it("relit l'article d'un id existant (modification d'une fiche)", () => {
    component.writeValue('a1');
    expect(referentiels.lireArticleReferentiel).toHaveBeenCalledWith({ id: 'a1' });
    expect(component.articleCourant).toEqual(mp);
  });
});
