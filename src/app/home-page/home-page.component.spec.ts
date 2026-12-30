import { creerEspion } from '../../testing/espions';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HomePageComponent } from './home-page.component';
import { LoginService } from '../services/login.service';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { RouterTestingModule } from '@angular/router/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

describe('HomePageComponent', () => {
  let component: HomePageComponent;
  let fixture: ComponentFixture<HomePageComponent>;

  let loginService: jest.Mocked<LoginService>;
  let toastr: jest.Mocked<ToastrService>;
  let router: Router; // ✅ Router réel Angular

  beforeEach(async () => {
    // Lot 1 / 1g : `login()` garde le jeton en mémoire et charge les droits lui-même ;
    // le composant ne décode ni ne stocke plus rien.
    loginService = creerEspion('LoginService', ['login']);

    toastr = creerEspion('ToastrService', ['success', 'error', 'info']);

    await TestBed.configureTestingModule({
      imports: [
        HomePageComponent,          // Standalone
        ReactiveFormsModule,
        NoopAnimationsModule,
        RouterTestingModule         // ✅ Fournit Router + ActivatedRoute
      ],
      providers: [
        { provide: LoginService, useValue: loginService },
        { provide: ToastrService, useValue: toastr }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HomePageComponent);
    component = fixture.componentInstance;

    router = TestBed.inject(Router);
    jest.spyOn(router, 'navigateByUrl').mockReturnValue(Promise.resolve(true));

    fixture.detectChanges();
  });

  // ===============================
  // 🔹 TESTS GÉNÉRAUX
  // ===============================

  it('doit créer le composant', () => {
    expect(component).toBeTruthy();
  });

  it('formulaire invalide au chargement', () => {
    expect(component.contactForm.valid).toBe(false);
  });

  // ===============================
  // 🔹 UI / STATE
  // ===============================

  it('togglePasswordVisibility inverse la visibilité du mot de passe', () => {
    component.showPassword = false;
    component.togglePasswordVisibility();
    expect(component.showPassword).toBe(true);
  });

  it('toggleForm affiche le formulaire', () => {
    component.showForm = false;
    component.toggleForm();
    expect(component.showForm).toBe(true);
  });

  it('closeForm masque le formulaire', () => {
    component.showForm = true;
    component.closeForm();
    expect(component.showForm).toBe(false);
  });

  // ===============================
  // 🔹 LOGIN - SUCCÈS (1ère connexion)
  // ===============================

  it('redirige vers change-password si mustChangePassword = true', fakeAsync(() => {
    loginService.login.mockReturnValue(of({ token: 'fake-token', mustChangePassword: true }));

    component.contactForm.setValue({
      email: 'test@mail.com',
      password: '123456'
    });

    component.login();
    tick(200); // simule le passage du temps pour les opérations asynchrones

    expect(loginService.login).toHaveBeenCalledWith('test@mail.com', '123456');
    expect(component.showForm).toBe(false);
    expect(toastr.info).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/change-password');


  }));

  // ===============================
  // 🔹 LOGIN - SUCCÈS (connexion normale)
  // ===============================

  it('redirige vers dashboard si login normal', fakeAsync(() => {
    loginService.login.mockReturnValue(of({ token: 'fake-token', mustChangePassword: false }));

    component.contactForm.setValue({
      email: 'admin@test.com',
      password: '123456'
    });

    component.login();
    tick(200); // simule le passage du temps pour les opérations asynchrones

    expect(loginService.login).toHaveBeenCalledWith('admin@test.com', '123456');
    expect(toastr.success).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/exploitation-v2/dashboard');


  }));

  // ===============================
  // 🔹 LOGIN - ERREUR
  // ===============================

  it('affiche une erreur toastr si login échoue', () => {
    loginService.login.mockReturnValue(
      throwError(() => ({ error: { message: 'Erreur login' } }))
    );

    component.contactForm.setValue({
      email: 'test@mail.com',
      password: 'wrong'
    });

    component.login();

    expect(toastr.error).toHaveBeenCalledWith(
      'Erreur login',
      'Erreur de connexion'
    );
  });

  it('message par défaut si le serveur n’en donne pas', () => {
    loginService.login.mockReturnValue(throwError(() => ({ status: 0 })));

    component.contactForm.setValue({ email: 'test@mail.com', password: 'x' });
    component.login();

    expect(toastr.error).toHaveBeenCalledWith('Email ou mot de passe incorrect', 'Erreur de connexion');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('ne stocke plus rien dans le localStorage', () => {
    localStorage.clear();
    loginService.login.mockReturnValue(of({ token: 'fake-token' }));

    component.contactForm.setValue({ email: 'test@mail.com', password: '123456' });
    component.login();

    expect(localStorage.length).toBe(0);
  });

  // ===============================
  // 🔹 SECOND FACTEUR (lot 1 / 1k)
  // ===============================

  it('202 : affiche l’étape du code, sans navigation ni message de bienvenue', () => {
    loginService.login.mockReturnValue(of({ deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: 60 }));
    component.toggleForm();
    component.contactForm.setValue({ email: 'dg@exemple.test', password: 'secret' });

    component.login();
    fixture.detectChanges();

    expect(component.etapeCode?.defi).toBe('defi-1');
    expect(fixture.nativeElement.querySelector('[data-testid="connexion-code"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="connexion-valider"]')).toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(toastr.success).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('code validé : connexion comme avec le mot de passe seul', () => {
    component.etapeCode = { deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: 60 };
    component.connecte({ token: 'jeton' });

    expect(component.etapeCode).toBeNull();
    expect(toastr.success).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/exploitation-v2/dashboard');
  });

  it('étape abandonnée (verrouillage) : retour au mot de passe avec le message', () => {
    component.etapeCode = { deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: 60 };
    component.abandonCode('Compte verrouillé.');

    expect(component.etapeCode).toBeNull();
    expect(toastr.error).toHaveBeenCalledWith('Compte verrouillé.', 'Erreur de connexion');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  // ===============================
  // 🔹 NAVIGATION SECONDAIRE
  // ===============================

  it('redirige vers super-admin-login', () => {
    component.SuperAdminLogin();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/super-admin-login');


  });

  it('redirige vers code-pin', () => {
    component.CodePinPage();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/code-pin');


  });
});
