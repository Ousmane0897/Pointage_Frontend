import { creerEspion } from '../testing/espions';
import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController
} from '@angular/common/http/testing';
import {
  HTTP_INTERCEPTORS,
  HttpClient
} from '@angular/common/http';
import { of } from 'rxjs';

import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';

import { AuthInterceptor } from './auth.interceptor';
import { LoginService } from './services/login.service';

/**
 * Intercepteur du lot 1 / 1g : jeton en mémoire, cookie de rafraîchissement sur
 * `/api/login/**`, un seul rafraîchissement sur 401, codes 403 `COMPTE_DESACTIVE` / `ACCES_REFUSE`.
 */
describe('AuthInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let loginServiceSpy: jest.Mocked<LoginService>;
  let routerSpy: jest.Mocked<Router>;
  let toastrSpy: jest.Mocked<ToastrService>;

  beforeEach(() => {
    loginServiceSpy = creerEspion('LoginService', ['getToken', 'rafraichir', 'fermer']);
    routerSpy = creerEspion('Router', ['navigateByUrl']);
    toastrSpy = creerEspion('ToastrService', ['error', 'success', 'info', 'warning']);

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: LoginService, useValue: loginServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: ToastrService, useValue: toastrSpy },
        {
          provide: HTTP_INTERCEPTORS,
          useClass: AuthInterceptor,
          multi: true
        }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  // ======================================================
  // 🔹 JETON ET COOKIE
  // ======================================================

  it('ajoute le jeton en mémoire sur une route protégée', () => {
    loginServiceSpy.getToken.mockReturnValue('fake-jwt-token');

    http.get('/api/employes').subscribe();

    const req = httpMock.expectOne('/api/employes');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt-token');
    expect(req.request.withCredentials).toBe(false);
    req.flush({});
  });

  it('ne touche pas une URL hors /api/', () => {
    loginServiceSpy.getToken.mockReturnValue('fake-jwt-token');

    http.get('/assets/config.json').subscribe();

    const req = httpMock.expectOne('/assets/config.json');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  ['/api/login', '/api/login/rafraichir', '/api/login/deconnexion',
    '/api/login/deuxieme-facteur', '/api/login/deuxieme-facteur/renvoyer'].forEach(url => {
    it(`${url} : cookie, jamais de jeton`, () => {
      loginServiceSpy.getToken.mockReturnValue('fake-jwt-token');

      http.post(url, {}).subscribe();

      const req = httpMock.expectOne(url);
      expect(req.request.headers.has('Authorization')).toBe(false);
      expect(req.request.withCredentials).toBe(true);
      req.flush({});
    });
  });

  it('second facteur (1k) : un code faux (401) remonte tel quel, sans rafraîchissement ni fin de session', () => {
    let statut = 0;
    http.post('/api/login/deuxieme-facteur', {}).subscribe({ error: e => (statut = e.status) });

    httpMock.expectOne('/api/login/deuxieme-facteur')
      .flush({ error: 'CODE_INVALIDE' }, { status: 401, statusText: 'Unauthorized' });

    expect(statut).toBe(401);
    expect(loginServiceSpy.rafraichir).not.toHaveBeenCalled();
    expect(loginServiceSpy.fermer).not.toHaveBeenCalled();
  });

  it('change-password : jeton et cookie (route authentifiée)', () => {
    loginServiceSpy.getToken.mockReturnValue('fake-jwt-token');

    http.post('/api/login/change-password', {}).subscribe();

    const req = httpMock.expectOne('/api/login/change-password');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt-token');
    expect(req.request.withCredentials).toBe(true);
    req.flush({});
  });

  it('change-password sur 401 (jeton expiré pendant la saisie) : rafraîchit puis rejoue avec cookie', () => {
    loginServiceSpy.getToken.mockReturnValueOnce('ancien').mockReturnValue('nouveau');
    loginServiceSpy.rafraichir.mockReturnValue(of('nouveau'));

    const suivant = jest.fn();
    http.post('/api/login/change-password', { newPassword: 'x' }).subscribe({ next: suivant });

    httpMock.expectOne('/api/login/change-password').flush({}, { status: 401, statusText: 'Unauthorized' });
    const rejouee = httpMock.expectOne('/api/login/change-password');
    expect(rejouee.request.headers.get('Authorization')).toBe('Bearer nouveau');
    expect(rejouee.request.withCredentials).toBe(true);
    rejouee.flush({ token: 'jeton-final' });

    expect(loginServiceSpy.rafraichir).toHaveBeenCalledTimes(1);
    expect(suivant).toHaveBeenCalled();
  });

  it('le pointage public (POST /api/pointages) part sans jeton', () => {
    loginServiceSpy.getToken.mockReturnValue('fake-jwt-token');

    http.post('/api/pointages', {}).subscribe();

    const req = httpMock.expectOne('/api/pointages');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('les vues superviseur des pointages (GET) portent le jeton', () => {
    loginServiceSpy.getToken.mockReturnValue('fake-jwt-token');

    http.get('/api/pointages/jour').subscribe();

    const req = httpMock.expectOne('/api/pointages/jour');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt-token');
    req.flush({});
  });

  it('sans jeton, la requête part sans en-tête', () => {
    loginServiceSpy.getToken.mockReturnValue(null);

    http.get('/api/employes').subscribe();

    const req = httpMock.expectOne('/api/employes');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  // ======================================================
  // 🔹 401 : UN SEUL RAFRAÎCHISSEMENT
  // ======================================================

  it('401 : rafraîchit puis rejoue la requête avec le nouveau jeton', () => {
    loginServiceSpy.getToken.mockReturnValue('ancien');
    loginServiceSpy.rafraichir.mockImplementation(() => {
      loginServiceSpy.getToken.mockReturnValue('nouveau');
      return of('nouveau');
    });

    let reponse: unknown;
    http.get('/api/employes').subscribe(r => (reponse = r));

    httpMock.expectOne('/api/employes').flush({}, { status: 401, statusText: 'Unauthorized' });
    const rejeu = httpMock.expectOne('/api/employes');
    expect(rejeu.request.headers.get('Authorization')).toBe('Bearer nouveau');
    rejeu.flush({ ok: true });

    expect(reponse).toEqual({ ok: true });
    expect(loginServiceSpy.rafraichir).toHaveBeenCalledTimes(1);
    expect(loginServiceSpy.fermer).not.toHaveBeenCalled();
  });

  it('401 puis rafraîchissement refusé : session terminée, retour à l’accueil', () => {
    loginServiceSpy.getToken.mockReturnValue('ancien');
    loginServiceSpy.rafraichir.mockReturnValue(of(null));

    const suivant = jest.fn();
    const termine = jest.fn();
    http.get('/api/employes').subscribe({ next: suivant, complete: termine });

    httpMock.expectOne('/api/employes').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(loginServiceSpy.fermer).toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/');
    expect(toastrSpy.error).toHaveBeenCalled();
    expect(suivant).not.toHaveBeenCalled();
    expect(termine).toHaveBeenCalled();
  });

  it('un 401 sur la connexion elle-même ne déclenche pas de rafraîchissement', () => {
    let erreur: { status?: number } | undefined;
    http.post('/api/login', {}).subscribe({ error: e => (erreur = e) });

    httpMock.expectOne('/api/login').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(erreur?.status).toBe(401);
    expect(loginServiceSpy.rafraichir).not.toHaveBeenCalled();
  });

  // ======================================================
  // 🔹 403
  // ======================================================

  it('403 COMPTE_DESACTIVE : session fermée, retour à l’accueil', () => {
    loginServiceSpy.getToken.mockReturnValue('jeton');

    http.get('/api/employes').subscribe();
    httpMock.expectOne('/api/employes')
      .flush({ error: 'COMPTE_DESACTIVE' }, { status: 403, statusText: 'Forbidden' });

    expect(loginServiceSpy.fermer).toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/');
    expect(toastrSpy.error).toHaveBeenCalled();
  });

  it('403 ACCES_REFUSE : message, la requête échoue, la session reste ouverte', () => {
    loginServiceSpy.getToken.mockReturnValue('jeton');

    let erreur: { status?: number } | undefined;
    http.get('/api/employes').subscribe({ error: e => (erreur = e) });
    httpMock.expectOne('/api/employes')
      .flush({ error: 'ACCES_REFUSE' }, { status: 403, statusText: 'Forbidden' });

    expect(erreur?.status).toBe(403);
    expect(toastrSpy.warning).toHaveBeenCalled();
    expect(loginServiceSpy.fermer).not.toHaveBeenCalled();
  });

  it('les autres erreurs sont propagées telles quelles', () => {
    loginServiceSpy.getToken.mockReturnValue('jeton');

    let erreur: { status?: number } | undefined;
    http.get('/api/employes').subscribe({ error: e => (erreur = e) });
    httpMock.expectOne('/api/employes').flush({}, { status: 500, statusText: 'Erreur' });

    expect(erreur?.status).toBe(500);
    expect(loginServiceSpy.rafraichir).not.toHaveBeenCalled();
    expect(toastrSpy.warning).not.toHaveBeenCalled();
  });

  it('should be created', () => {
    const interceptor = TestBed.inject(AuthInterceptor);
    expect(interceptor).toBeTruthy();
  });
});
