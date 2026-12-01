import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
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

  beforeEach(() => {
    const loginSpy = creerEspion('LoginService', [
      'isLoggedIn',
      'getMustChangePassword'
    ]);

    const routerSpy = creerEspion('Router', ['navigate']);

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
  // 1️⃣ ROUTES JAMAIS BLOQUÉES
  // ======================================================
  it('should allow access to /super-admin-login', () => {
    const state = createState('/super-admin-login');

    const result = guard.canActivate(mockRoute, state);

    expect(result).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('should allow access to /change-password', () => {
    const state = createState('/change-password');

    const result = guard.canActivate(mockRoute, state);

    expect(result).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  // ======================================================
  // 2️⃣ UTILISATEUR NON CONNECTÉ
  // ======================================================
  it('should redirect to login if user is not logged in', () => {
    loginService.isLoggedIn.mockReturnValue(false);
    loginService.getMustChangePassword.mockReturnValue(false);

    const state = createState('/dashboard');

    const result = guard.canActivate(mockRoute, state);

    expect(result).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/super-admin-login']);
  });

  // ======================================================
  // 3️⃣ PREMIÈRE CONNEXION (CHANGEMENT MOT DE PASSE)
  // ======================================================
  it('should redirect to change-password if must change password', () => {
    loginService.isLoggedIn.mockReturnValue(true);
    loginService.getMustChangePassword.mockReturnValue(true);

    const state = createState('/dashboard');

    const result = guard.canActivate(mockRoute, state);

    expect(result).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/change-password']);
  });

  // ======================================================
  // 4️⃣ UTILISATEUR CONNECTÉ & OK
  // ======================================================
  it('should allow access if user is logged in and password is ok', () => {
    loginService.isLoggedIn.mockReturnValue(true);
    loginService.getMustChangePassword.mockReturnValue(false);

    const state = createState('/dashboard');

    const result = guard.canActivate(mockRoute, state);

    expect(result).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  // ======================================================
  // 5️⃣ CAS LIMITE : change-password autorisé même si mustChangePassword = true
  // ======================================================
  it('should allow access to /change-password even if mustChangePassword is true', () => {
    loginService.isLoggedIn.mockReturnValue(true);
    loginService.getMustChangePassword.mockReturnValue(true);

    const state = createState('/change-password');

    const result = guard.canActivate(mockRoute, state);

    expect(result).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

});
