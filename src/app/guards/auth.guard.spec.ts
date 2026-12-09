import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { AuthGuard } from './auth.guard';
import { LoginService } from '../services/login.service';

describe('AuthGuard', () => {
  let guard: AuthGuard;
  let loginService: jest.Mocked<LoginService>;
  let router: jest.Mocked<Router>;

  const mockRoute = {} as ActivatedRouteSnapshot;

  const createState = (url: string): RouterStateSnapshot =>
    ({ url } as RouterStateSnapshot);

  /** Arbre d'URL factice : la garde renvoie un `UrlTree` au lieu de naviguer elle-même. */
  const arbre = (commandes: unknown[]) => ({ commandes } as unknown as UrlTree);

  beforeEach(() => {
    const loginSpy = creerEspion('LoginService', [
      'isLoggedIn',
      'getMustChangePassword'
    ]);

    const routerSpy = creerEspion<Router>('Router', ['navigate', 'createUrlTree']);
    routerSpy.createUrlTree.mockImplementation(arbre);

    TestBed.configureTestingModule({
      providers: [
        AuthGuard,
        { provide: LoginService, useValue: loginSpy },
        { provide: Router, useValue: routerSpy }
      ]
    });

    guard = TestBed.inject(AuthGuard);
    loginService = TestBed.inject(LoginService) as jest.Mocked<LoginService>;
    router = TestBed.inject(Router) as jest.Mocked<Router>;
  });

  // ======================================================
  // 1️⃣ ROUTE JAMAIS BLOQUÉE
  // ======================================================
  it('laisse toujours passer /super-admin-login, même sans session', () => {
    loginService.isLoggedIn.mockReturnValue(false);

    const result = guard.canActivate(mockRoute, createState('/super-admin-login'));

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  // ======================================================
  // 2️⃣ PAS DE SESSION (aucun jeton en mémoire après la reprise au démarrage)
  // ======================================================
  it('renvoie vers la connexion sans session', () => {
    loginService.isLoggedIn.mockReturnValue(false);
    loginService.getMustChangePassword.mockReturnValue(false);

    const result = guard.canActivate(mockRoute, createState('/dashboard'));

    expect(result).toEqual(arbre(['/super-admin-login']));
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('protège aussi /change-password sans session', () => {
    loginService.isLoggedIn.mockReturnValue(false);

    const result = guard.canActivate(mockRoute, createState('/change-password'));

    expect(result).toEqual(arbre(['/super-admin-login']));
  });

  // ======================================================
  // 3️⃣ PREMIÈRE CONNEXION (CHANGEMENT MOT DE PASSE)
  // ======================================================
  it('renvoie vers le changement de mot de passe s’il est exigé', () => {
    loginService.isLoggedIn.mockReturnValue(true);
    loginService.getMustChangePassword.mockReturnValue(true);

    const result = guard.canActivate(mockRoute, createState('/dashboard'));

    expect(result).toEqual(arbre(['/change-password']));
  });

  // ======================================================
  // 4️⃣ SESSION OUVERTE ET MOT DE PASSE À JOUR
  // ======================================================
  it('laisse passer une session ouverte', () => {
    loginService.isLoggedIn.mockReturnValue(true);
    loginService.getMustChangePassword.mockReturnValue(false);

    const result = guard.canActivate(mockRoute, createState('/dashboard'));

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  // ======================================================
  // 5️⃣ CAS LIMITE : /change-password ouvert si le changement est exigé
  // ======================================================
  it('laisse passer /change-password quand le changement est exigé', () => {
    loginService.isLoggedIn.mockReturnValue(true);
    loginService.getMustChangePassword.mockReturnValue(true);

    const result = guard.canActivate(mockRoute, createState('/change-password'));

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

});
