import { creerEspion } from '../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';

import { SuperAdminLoginPageComponent } from './super-admin-login-page.component';
import { LoginService } from '../services/login.service';

/**
 * Page de connexion (lot 1 / 1g) : `LoginService.login()` garde le jeton en mémoire et charge
 * les droits ; la page ne fait plus qu'afficher un message et naviguer.
 */
describe('SuperAdminLoginPageComponent', () => {
  let component: SuperAdminLoginPageComponent;
  let fixture: ComponentFixture<SuperAdminLoginPageComponent>;
  let loginService: jest.Mocked<LoginService>;
  let toastr: jest.Mocked<ToastrService>;
  let router: jest.Mocked<Router>;

  beforeEach(async () => {
    loginService = creerEspion('LoginService', ['login']);
    toastr = creerEspion('ToastrService', ['success', 'error', 'info']);
    router = creerEspion('Router', ['navigateByUrl']);

    await TestBed.configureTestingModule({
      imports: [SuperAdminLoginPageComponent],
      providers: [
        { provide: LoginService, useValue: loginService },
        { provide: ToastrService, useValue: toastr },
        { provide: Router, useValue: router },
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(SuperAdminLoginPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('togglePasswordVisibility inverse la visibilité', () => {
    component.togglePasswordVisibility();
    expect(component.showPassword).toBe(true);
  });

  it('connexion normale : message de bienvenue puis tableau de bord', () => {
    loginService.login.mockReturnValue(of({ token: 'jeton' }));
    component.email = 'dg@exemple.test';
    component.password = 'secret';

    component.login();

    expect(loginService.login).toHaveBeenCalledWith('dg@exemple.test', 'secret');
    expect(toastr.success).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/exploitation-v2/dashboard');
  });

  it('202 (1k) : étape du code, sans navigation', () => {
    loginService.login.mockReturnValue(of({ deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: 60 }));

    component.login();

    expect(component.etapeCode?.telephoneMasque).toBe('+221 •• ••• •• 34');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('code validé (1k) : tableau de bord ; étape abandonnée : retour au mot de passe', () => {
    component.etapeCode = { deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: 60 };
    component.connecte({ token: 'jeton' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/exploitation-v2/dashboard');

    component.etapeCode = { deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: 60 };
    component.password = 'secret';
    component.abandonCode('Ce code a expiré.');
    expect(component.etapeCode).toBeNull();
    expect(component.password).toBe('');
    expect(toastr.error).toHaveBeenCalledWith('Ce code a expiré.', 'Erreur de connexion');
  });

  it('première connexion : passage obligé par le changement de mot de passe', () => {
    loginService.login.mockReturnValue(of({ token: 'jeton', mustChangePassword: true }));

    component.login();

    expect(toastr.info).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/change-password');
  });

  it('refus du serveur (compte verrouillé) : message du serveur, pas de navigation', () => {
    loginService.login.mockReturnValue(throwError(() => ({
      status: 423, error: { error: 'COMPTE_VERROUILLE', message: 'Compte verrouillé 15 minutes' },
    })));

    component.login();

    expect(toastr.error).toHaveBeenCalledWith('Compte verrouillé 15 minutes', 'Erreur de connexion');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('erreur sans message : libellé par défaut', () => {
    loginService.login.mockReturnValue(throwError(() => ({ status: 0 })));

    component.login();

    expect(toastr.error).toHaveBeenCalledWith('Email ou mot de passe incorrect', 'Erreur de connexion');
  });
});
