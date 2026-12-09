import { creerEspion } from '../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { FormsModule, NgForm } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { ChangementPasswordComponent } from './changement-password.component';
import { LoginService } from '../services/login.service';
import { ToastrService } from 'ngx-toastr';

describe('ChangementPasswordComponent', () => {
  let component: ChangementPasswordComponent;
  let fixture: ComponentFixture<ChangementPasswordComponent>;

  let loginService: jest.Mocked<LoginService>;
  let toastr: jest.Mocked<ToastrService>;
  let router: jest.Mocked<Router>;

  beforeEach(async () => {
    // Lot 1 / 1g : plus de rôle ni de poste ; le compte est celui du jeton, côté serveur.
    const loginSpy = creerEspion('LoginService', ['changePassword']);

    const toastrSpy = creerEspion('ToastrService', [
      'success',
      'error'
    ]);

    const routerSpy = creerEspion('Router', ['navigate', 'navigateByUrl']);

    await TestBed.configureTestingModule({
      // ✅ Standalone component → imports
      imports: [ChangementPasswordComponent, FormsModule],
      providers: [
        { provide: LoginService, useValue: loginSpy },
        { provide: ToastrService, useValue: toastrSpy },
        { provide: Router, useValue: routerSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ChangementPasswordComponent);
    component = fixture.componentInstance;

    loginService = TestBed.inject(LoginService) as jest.Mocked<LoginService>;
    toastr = TestBed.inject(ToastrService) as jest.Mocked<ToastrService>;
    router = TestBed.inject(Router) as jest.Mocked<Router>;
  });

  // =====================================================
  // 1️⃣ Création
  // =====================================================
  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // =====================================================
  // 3️⃣ Formulaire invalide
  // =====================================================
  it('should show error if form is invalid', () => {
    const fakeForm = { invalid: true } as NgForm;

    component.submit(fakeForm);

    expect(toastr.error).toHaveBeenCalledWith(
      'Veuillez remplir tous les champs correctement',
      'Erreur'
    );
  });

  // =====================================================
  // 5️⃣ Succès changement mot de passe
  // =====================================================
  it('should change password successfully and navigate', () => {
    const fakeForm = { invalid: false } as NgForm;

    loginService.changePassword.mockReturnValue(
      of({ message: 'Mot de passe changé', token: 'JWT_TOKEN' })
    );

    component.model.oldPassword = 'old';
    component.model.newPassword = 'new';
    component.model.confirmNewPassword = 'new';

    component.submit(fakeForm);

    expect(loginService.changePassword).toHaveBeenCalledWith('old', 'new', 'new');
    expect(toastr.success).toHaveBeenCalledWith(
      'Mot de passe changé',
      'Succès'
    );
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/exploitation-v2/dashboard');
  });

  it('formulaire invalide : aucun appel serveur', () => {
    component.submit({ invalid: true } as NgForm);
    expect(loginService.changePassword).not.toHaveBeenCalled();
  });

  it('message par défaut en cas de succès sans message', () => {
    loginService.changePassword.mockReturnValue(of({ message: '' }));
    component.submit({ invalid: false } as NgForm);
    expect(toastr.success).toHaveBeenCalledWith('Mot de passe changé', 'Succès');
  });

  // =====================================================
  // 6️⃣ Erreur backend
  // =====================================================
  it('should show error message on backend error', () => {
    const fakeForm = { invalid: false } as NgForm;

    loginService.changePassword.mockReturnValue(
      throwError(() => ({
        error: { message: 'Ancien mot de passe incorrect' }
      }))
    );

    component.submit(fakeForm);

    expect(toastr.error).toHaveBeenCalledWith(
      'Ancien mot de passe incorrect',
      'Erreur'
    );
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
