import { creerEspion } from '../../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../lucide-icons';
import {
  CasATrancherArticlesComponent,
  actionsArticle,
  genreCible,
} from './cas-a-trancher-articles.component';
import { RapprochementsService } from '../../../../api/services/rapprochements.service';
import { ReferentielsService } from '../../../../api/services/referentiels.service';
import { DroitsService } from '../../../../services/droits.service';
import { FamillesArticlesService } from '../../../../services/familles-articles.service';
import { RapprochementArticleDto } from '../../../../api/models/rapprochement-article-dto';

const UNITE: RapprochementArticleDto = {
  id: 'r1', nature: 'ARTICLE_PHYTO', motif: 'UNITE_A_CONFIRMER', statut: 'A_TRAITER', version: 3,
  objet: { code: 'PHY-E2E-HOM-1', libelle: 'Herbicide repris', unite: 'L', detail: 'Unité posée par défaut à la reprise' },
};
const RECLASSEMENT: RapprochementArticleDto = {
  id: 'r2', nature: 'ARTICLE_FAMILLE', motif: 'RECLASSEMENT_PROPOSE', statut: 'A_TRAITER', familles: ['EMBALLAGES'],
};

/** Stock › Cas à trancher du catalogue (lot 1 / 1e). */
describe('CasATrancherArticlesComponent', () => {
  let fixture: ComponentFixture<CasATrancherArticlesComponent>;
  let api: jest.Mocked<RapprochementsService>;

  beforeEach(async () => {
    api = creerEspion<RapprochementsService>('RapprochementsService', ['listerRapprochementsArticles', 'deciderRapprochementArticle']);
    api.listerRapprochementsArticles.mockReturnValue(of([RECLASSEMENT]));
    api.deciderRapprochementArticle.mockReturnValue(of(UNITE));
    const droits = creerEspion<DroitsService>('DroitsService', ['peut']);
    droits.peut.mockReturnValue(true);
    const familles = creerEspion<FamillesArticlesService>('FamillesArticlesService', ['familles']);
    familles.familles.mockReturnValue(of(FamillesArticlesService.repli()));

    await TestBed.configureTestingModule({
      imports: [CasATrancherArticlesComponent],
      providers: [
        LucideIconsProvider,
        { provide: RapprochementsService, useValue: api },
        { provide: ReferentielsService, useValue: creerEspion('ReferentielsService', ['rechercherArticlesReferentiel', 'lireArticleReferentiel']) },
        { provide: DroitsService, useValue: droits },
        { provide: FamillesArticlesService, useValue: familles },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CasATrancherArticlesComponent);
    fixture.detectChanges();
  });

  it('IGNORER n’est offert ni pour la MP, ni pour le phyto, ni pour le parc', () => {
    expect(actionsArticle({ nature: 'ARTICLE_MP' })).toEqual(['LIER', 'CREER']);
    expect(actionsArticle({ nature: 'ARTICLE_PHYTO', motif: 'ARTICLE_AMBIGU' })).toEqual(['LIER', 'CREER']);
    expect(actionsArticle({ nature: 'ARTICLE_MATERIEL' })).toEqual(['LIER', 'CREER']);
    expect(actionsArticle({ nature: 'ARTICLE_LEGACY' })).toContain('IGNORER');
    expect(actionsArticle(RECLASSEMENT)).toEqual(['LIER', 'IGNORER']);
    expect(actionsArticle({ nature: 'ARTICLE_FAMILLE', motif: 'TYPE_INCONNU' })).toEqual(['LIER']);
  });

  it('la cible est une famille, une unité ou un article selon le cas', () => {
    expect(genreCible(RECLASSEMENT, 'LIER')).toBe('FAMILLE');
    expect(genreCible(UNITE, 'CONFIRMER')).toBe('UNITE');
    expect(genreCible({ nature: 'ARTICLE_MP' }, 'LIER')).toBe('ARTICLE');
    expect(genreCible({ nature: 'ARTICLE_MP' }, 'CREER')).toBeNull();
  });

  it('reclassement : famille proposée choisie d’avance', () => {
    const c = fixture.componentInstance;
    c.ouvrir(RECLASSEMENT);
    expect(c.decision).toEqual({ action: 'LIER', cibleId: 'EMBALLAGES', motif: '' });
  });

  it('unité à confirmer : CONFIRMER avec l’unité corrigée, la version et le motif', () => {
    const c = fixture.componentInstance;
    c.ouvrir(UNITE);
    expect(c.decision.action).toBe('CONFIRMER');
    expect(c.decision.cibleId).toBe('L');
    c.decision.cibleId = 'KG';
    c.decision.motif = 'court';
    expect(c.decisionValide()).toBe(false);
    c.decision.motif = 'Fiche fournisseur : vendu au kilo';
    c.decider();
    expect(api.deciderRapprochementArticle).toHaveBeenCalledWith({
      id: 'r1', body: { action: 'CONFIRMER', cibleId: 'KG', motif: 'Fiche fournisseur : vendu au kilo', version: 3 },
    });
  });
});
