import { creerEspion } from '../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { SidebarComponent } from './sidebar.component';
import { LoginService } from '../../services/login.service';
import { DroitsService } from '../../services/droits.service';
import { CongeService } from '../../services/conge.service';
import { MoiService } from '../../api/services/moi.service';
import { MoiDroitsDto } from '../../api/models/moi-droits-dto';
import { LucideIconsProvider } from '../../lucide-icons';

/**
 * Barre latérale (lot 1 / 1g) : les entrées dépendent des niveaux lus dans
 * `GET /api/moi/droits` (vrai `DroitsService`, `MoiService` simulé), LECTURE au moins.
 */
describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;
  let router: Router;
  let loginService: jest.Mocked<LoginService>;
  let congeService: jest.Mocked<CongeService>;
  let droits: DroitsService;

  const baseDroits: MoiDroitsDto['droits'] = {
    dashboard: 'LECTURE',
    'rh.dossierEmploye': 'LECTURE',
    'productionChimie.formulations': 'SAISIE',
    'productionChimie.lots': 'AUCUN',
    'terrain.sitesClients': 'AUCUN',
  };

  /** Remplace les droits du compte connecté. */
  const avecDroits = (d: MoiDroitsDto['droits']) => droits.droits$.next({ droits: d });

  /** Monte le composant (déclenche ngOnInit). */
  const monter = () => {
    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    loginService = creerEspion<LoginService>('LoginService', ['deconnecter']);
    congeService = creerEspion<CongeService>('CongeService', ['compterAValider']);
    congeService.compterAValider.mockReturnValue(of({ total: 3, parNiveau: {} }) as never);

    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        // Vrai routeur : le gabarit rend des `routerLink` (ActivatedRoute requis).
        provideRouter([]),
        LucideIconsProvider,
        { provide: LoginService, useValue: loginService },
        { provide: CongeService, useValue: congeService },
        { provide: MoiService, useValue: { droits: jest.fn() } },
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', { get: () => '/admin/exploitation-v2/dashboard', configurable: true });
    droits = TestBed.inject(DroitsService);
    avecDroits(baseDroits);
    monter();
  });

  // =====================================================
  // 1️⃣ Création
  // =====================================================
  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // =====================================================
  // 2️⃣ ngOnInit : pastille « Validation congés »
  // =====================================================
  it('ne demande pas le compteur de congés sans rh.congesValidation', () => {
    expect(congeService.compterAValider).not.toHaveBeenCalled();
    expect(component.nbCongesAValider).toBe(0);
  });

  it('charge le compteur de congés pour un valideur', () => {
    avecDroits({ 'rh.congesValidation': 'VALIDATION' });
    monter();
    expect(congeService.compterAValider).toHaveBeenCalledTimes(1);
    expect(component.nbCongesAValider).toBe(3);
  });

  it('compteur en échec : silencieux, pastille à zéro', () => {
    congeService.compterAValider.mockReturnValue(throwError(() => new Error('500')));
    avecDroits({ 'rh.congesValidation': 'VALIDATION' });
    monter();
    expect(component.nbCongesAValider).toBe(0);
  });

  // =====================================================
  // 3️⃣ Responsive logic
  // =====================================================
  /** jsdom expose `innerWidth` en simple valeur (pas d'accesseur à espionner). */
  const largeur = (px: number) =>
    Object.defineProperty(window, 'innerWidth', { value: px, configurable: true, writable: true });
  const largeurInitiale = window.innerWidth;
  afterEach(() => largeur(largeurInitiale));

  it('should close sidebar on tablet width', () => {
    largeur(800);

    component.handleResize();

    expect(component.isOpen).toBe(false);
  });

  it('should open sidebar on desktop width', () => {
    largeur(1200);

    component.handleResize();

    expect(component.isOpen).toBe(true);
  });

  // =====================================================
  // 4️⃣ toggleSidebar
  // =====================================================
  it('should toggle sidebar', () => {
    const initial = component.isOpen;

    component.toggleSidebar();

    expect(component.isOpen).toBe(!initial);
  });

  // =====================================================
  // 5️⃣ Router helpers
  // =====================================================
  it('should return true if route is active', () => {
    expect(component.isActive('/admin/exploitation-v2/dashboard')).toBe(true);
  });

  it('should return true if route starts with prefix', () => {
    expect(component.isActivePrefix('/admin')).toBe(true);
  });

  // =====================================================
  // 5️⃣ bis — Rubrique « Congés » (onglets Calendrier / Déclarations)
  // =====================================================
  describe('estRubriqueConges', () => {
    /** `url` est redéfinie sur l'instance du routeur pour varier la route. */
    const setUrl = (url: string) =>
      Object.defineProperty(router, 'url', { get: () => url, configurable: true });

    it('surligne la rubrique sur le calendrier', () => {
      setUrl('/admin/rh/temps-et-presences/conges');
      expect(component.estRubriqueConges()).toBe(true);
    });

    it('surligne la rubrique sur les déclarations et leurs sous-routes', () => {
      setUrl('/admin/rh/temps-et-presences/absences');
      expect(component.estRubriqueConges()).toBe(true);

      setUrl('/admin/rh/temps-et-presences/absences/nouvelle');
      expect(component.estRubriqueConges()).toBe(true);
    });

    it('surligne la rubrique sur le formulaire et la fiche de demande', () => {
      setUrl('/admin/rh/temps-et-presences/conges/demande');
      expect(component.estRubriqueConges()).toBe(true);

      setUrl('/admin/rh/temps-et-presences/conges/demandes/abc123');
      expect(component.estRubriqueConges()).toBe(true);
    });

    it('surligne la rubrique sur « Mes demandes » (onglet de la rubrique)', () => {
      setUrl('/admin/rh/temps-et-presences/conges/mes-demandes');
      expect(component.estRubriqueConges()).toBe(true);
    });

    it('ne surligne PAS la rubrique sur la validation, entrée de menu distincte', () => {
      setUrl('/admin/rh/temps-et-presences/conges/validation');
      expect(component.estRubriqueConges()).toBe(false);
    });

    it('ignore les query params et le fragment', () => {
      setUrl('/admin/rh/temps-et-presences/conges?tab=1');
      expect(component.estRubriqueConges()).toBe(true);
    });

    it('atterrit sur les déclarations quand le droit `conges` manque', () => {
      avecDroits({ 'rh.absences': 'LECTURE' });
      expect(component.lienRubriqueConges()).toBe('/admin/rh/temps-et-presences/absences');

      avecDroits({ 'rh.conges': 'LECTURE', 'rh.absences': 'LECTURE' });
      expect(component.lienRubriqueConges()).toBe('/admin/rh/temps-et-presences/conges');
    });

    it('atterrit sur « Mes demandes » sans aucun droit RH (libre-service)', () => {
      avecDroits({});
      expect(component.lienRubriqueConges()).toBe('/admin/rh/temps-et-presences/conges/mes-demandes');
    });
  });

  // =====================================================
  // 5️⃣ ter — Rubrique « Bons » (onglets Entrée / Sortie)
  // =====================================================
  describe('estRubriqueBons', () => {
    const setUrl = (url: string) =>
      Object.defineProperty(router, 'url', { get: () => url, configurable: true });

    it('surligne la rubrique sur les deux racines', () => {
      setUrl('/admin/stock-v2/controle-mouvements/bons-entree');
      expect(component.estRubriqueBons()).toBe(true);

      setUrl('/admin/stock-v2/controle-mouvements/bons-sortie');
      expect(component.estRubriqueBons()).toBe(true);
    });

    it('surligne la rubrique sur les sous-routes (formulaire et fiche)', () => {
      setUrl('/admin/stock-v2/controle-mouvements/bons-entree/nouveau');
      expect(component.estRubriqueBons()).toBe(true);

      setUrl('/admin/stock-v2/controle-mouvements/bons-sortie/BON123/modifier');
      expect(component.estRubriqueBons()).toBe(true);
    });

    it('ne surligne PAS la rubrique sur les autres entrées du sous-menu', () => {
      setUrl('/admin/stock-v2/controle-mouvements/plafonds');
      expect(component.estRubriqueBons()).toBe(false);

      setUrl('/admin/stock-v2/controle-mouvements/workflow');
      expect(component.estRubriqueBons()).toBe(false);
    });

    it('ignore les query params et le fragment', () => {
      setUrl('/admin/stock-v2/controle-mouvements/bons-sortie?statut=SOUMIS');
      expect(component.estRubriqueBons()).toBe(true);
    });

    it('atterrit sur les sorties quand le droit `bonsEntree` manque', () => {
      avecDroits({ 'stock.bonsSortie': 'SAISIE' });
      expect(component.lienRubriqueBons()).toBe('/admin/stock-v2/controle-mouvements/bons-sortie');

      avecDroits({ 'stock.bonsEntree': 'LECTURE', 'stock.bonsSortie': 'SAISIE' });
      expect(component.lienRubriqueBons()).toBe('/admin/stock-v2/controle-mouvements/bons-entree');
    });
  });

  // =====================================================
  // 6️⃣ Droits (niveau LECTURE au moins)
  // =====================================================
  it('hasAccess : sous-rubrique au moins en LECTURE', () => {
    expect(component.hasAccess('dashboard')).toBe(true);
    expect(component.hasAccess('productionChimie.formulations')).toBe(true);
    expect(component.hasAccess('productionChimie.lots')).toBe(false);
    expect(component.hasAccess('terrain.sitesClients')).toBe(false);
    expect(component.hasAccess('parametres.utilisateurs')).toBe(false);
  });

  it('hasAccess : joker module.*', () => {
    expect(component.hasAccess('productionChimie.*')).toBe(true);
    expect(component.hasAccess('terrain.*')).toBe(false);
  });

  it('expose la section RH dès qu’une fonctionnalité RH est ouverte', () => {
    expect(component.accessGestionPersonnel()).toBe(true);
    expect(component.accessRessourcesHumaines()).toBe(true);
    expect(component.accessPaie()).toBe(false);
  });

  it('masque la section RH sans aucun droit RH', () => {
    avecDroits({ dashboard: 'LECTURE' });
    expect(component.accessRessourcesHumaines()).toBe(false);
  });

  it('barème des congés : rh.conges ou parametres.seuils', () => {
    avecDroits({ 'parametres.seuils': 'SAISIE' });
    expect(component.accessRh('congesParametres')).toBe(true);
    avecDroits({ 'rh.conges': 'LECTURE' });
    expect(component.accessRh('congesParametres')).toBe(true);
    avecDroits({});
    expect(component.accessRh('congesParametres')).toBe(false);
  });

  it('jours fériés : n’importe quel droit RH', () => {
    avecDroits({ 'rh.sanctions': 'LECTURE' });
    expect(component.accessRh('joursFeries')).toBe(true);
    expect(component.accessTempsPresences()).toBe(true);
  });

  it('expose Industrie dès qu’une sous-rubrique Production Chimie est ouverte', () => {
    expect(component.accessProductionChimie()).toBe(true);
    expect(component.accessIndustrie()).toBe(true);
  });

  it('masque Terrain quand toutes ses sous-rubriques sont à AUCUN', () => {
    expect(component.accessTerrain()).toBe(false);
  });

  it('Stock v2 : chaque bloc selon ses sous-rubriques', () => {
    avecDroits({ 'stock.marges': 'LECTURE' });
    expect(component.accessValorisationFinanciere()).toBe(true);
    expect(component.accessStock()).toBe(false);
    expect(component.accessControleMouvements()).toBe(false);
    expect(component.accessAnalyseConsommations()).toBe(false);
    expect(component.accessStockV2()).toBe(true);
  });

  it('droits vidés (déconnexion) : plus aucune entrée', () => {
    droits.vider();
    expect(component.hasAccess('dashboard')).toBe(false);
    expect(component.accessRessourcesHumaines()).toBe(false);
    expect(component.accessStockV2()).toBe(false);
  });

  // =====================================================
  // 7️⃣ Dropdowns
  // =====================================================
  it('should toggle the Ressources Humaines dropdown', () => {
    component.toggleDropdownRessourcesHumaines('rh');
    expect(component.openDropdownRessourcesHumaines).toBe('rh');

    component.toggleDropdownRessourcesHumaines('rh');
    expect(component.openDropdownRessourcesHumaines).toBeNull();
  });

  it('should toggle the Production Chimie dropdown', () => {
    component.toggleDropdownProductionChimie('pc');
    expect(component.openDropdownProductionChimie).toBe('pc');
  });

  it('should toggle the Terrain dropdown', () => {
    component.toggleDropdownTerrain('terrain');
    expect(component.openDropdownTerrain).toBe('terrain');
  });

  // =====================================================
  // 8️⃣ Logout
  // =====================================================
  it('logout délègue la déconnexion (révocation serveur, retour à l’accueil) à LoginService', () => {
    component.logout();

    expect(loginService.deconnecter).toHaveBeenCalledTimes(1);
  });
});
