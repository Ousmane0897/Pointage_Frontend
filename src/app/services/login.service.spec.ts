import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { of } from 'rxjs';

import { LoginService } from './login.service';
import { DroitsService } from './droits.service';
import { MoiService } from '../api/services/moi.service';
import { MoiDroitsDto } from '../api/models/moi-droits-dto';
import { environment } from '../../environments/environment';
import { ApiConfiguration } from '../api/api-configuration';
import { estEtapeDeuxiemeFacteur } from './login.service';

/**
 * Session du lot 1 / 1g : jeton d'accès en mémoire, rafraîchissement par cookie HttpOnly,
 * droits lus dans `GET /api/moi/droits` (le vrai `DroitsService`, `MoiService` simulé).
 */
describe('LoginService', () => {
  let service: LoginService;
  let droits: DroitsService;
  let httpMock: HttpTestingController;
  let routerSpy: jest.Mocked<Router>;
  let moi: { droits: jest.Mock };

  const baseUrl = environment.apiUrl;

  const DROITS: MoiDroitsDto = {
    compte: {
      email: ' Test@Mail.com ',
      nomComplet: 'Ousmane Diouf',
      mustChangePassword: false,
      profils: ['DIRECTION'],
    },
    droits: { dashboard: 'LECTURE' },
  };

  /** Connexion réussie : jeton reçu, droits chargés. */
  const connecter = (reponse: { token: string; mustChangePassword?: boolean } = { token: 'jeton-1' }) => {
    service.login('test@mail.com', '1234').subscribe();
    httpMock.expectOne(`${baseUrl}/login`).flush(reponse);
  };

  beforeEach(() => {
    routerSpy = creerEspion('Router', ['navigateByUrl']);
    moi = { droits: jest.fn().mockReturnValue(of(DROITS)) };

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        LoginService,
        { provide: Router, useValue: routerSpy },
        { provide: MoiService, useValue: moi },
        // Client généré (connexion et second facteur, 1k) : même racine que app.config.
        { provide: ApiConfiguration, useValue: Object.assign(new ApiConfiguration(), { rootUrl: environment.apiUrl.replace(/\/api\/?$/, '') }) },
      ]
    });

    service = TestBed.inject(LoginService);
    droits = TestBed.inject(DroitsService);
    httpMock = TestBed.inject(HttpTestingController);
    localStorage.clear();
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  // ===============================
  // 🔹 CONNEXION
  // ===============================

  it('appelle POST /login (client généré ; le cookie est ajouté par l’intercepteur), garde le jeton en mémoire puis charge les droits', () => {
    let reponse: unknown;
    service.login('test@mail.com', '1234').subscribe(r => (reponse = r));

    const req = httpMock.expectOne(`${baseUrl}/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'test@mail.com', password: '1234' });
    req.flush({ token: 'jeton-1' });

    expect(reponse).toEqual({ token: 'jeton-1' });
    expect(service.getToken()).toBe('jeton-1');
    expect(service.isLoggedIn()).toBe(true);
    expect(moi.droits).toHaveBeenCalledTimes(1);
    expect(droits.courant).toEqual(DROITS);
  });

  it('ne stocke plus rien dans le localStorage', () => {
    connecter();
    expect(localStorage.length).toBe(0);
  });

  it('identité lue dans les droits, plus dans le jeton', () => {
    connecter();
    expect(service.getUserEmail()).toBe('test@mail.com');
    expect(service.getFirstNameLastName()).toBe('Ousmane Diouf');
  });

  it('pas de session avant la connexion', () => {
    expect(service.getToken()).toBeNull();
    expect(service.isLoggedIn()).toBe(false);
    expect(service.getUserEmail()).toBeNull();
  });

  it('échec de connexion : aucune session ouverte', () => {
    let erreur: unknown;
    service.login('test@mail.com', 'faux').subscribe({ error: e => (erreur = e) });
    httpMock.expectOne(`${baseUrl}/login`).flush({ error: 'IDENTIFIANTS' }, { status: 401, statusText: 'Unauthorized' });

    expect(erreur).toBeTruthy();
    expect(service.isLoggedIn()).toBe(false);
    expect(moi.droits).not.toHaveBeenCalled();
  });

  // ===============================
  // 🔹 SECOND FACTEUR (lot 1 / 1k)
  // ===============================

  const ETAPE = { deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: 60 };

  it('202 : rend l’étape du second facteur sans ouvrir de session ni lire les droits', () => {
    let reponse: unknown;
    service.login('test@mail.com', '1234').subscribe(r => (reponse = r));
    httpMock.expectOne(`${baseUrl}/login`).flush(ETAPE, { status: 202, statusText: 'Accepted' });

    expect(estEtapeDeuxiemeFacteur(reponse as never)).toBe(true);
    expect(reponse).toEqual(ETAPE);
    expect(service.isLoggedIn()).toBe(false);
    expect(moi.droits).not.toHaveBeenCalled();
  });

  it('verifierCode() envoie le défi et le code, puis ouvre la session et lit les droits', () => {
    service.verifierCode('defi-1', '123456').subscribe();

    const req = httpMock.expectOne(`${baseUrl}/login/deuxieme-facteur`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ defi: 'defi-1', code: '123456' });
    req.flush({ token: 'jeton-2fa' });

    expect(service.getToken()).toBe('jeton-2fa');
    expect(moi.droits).toHaveBeenCalledTimes(1);
  });

  it('verifierCode() refusé : aucune session ouverte', () => {
    let erreur: unknown;
    service.verifierCode('defi-1', '000000').subscribe({ error: e => (erreur = e) });
    httpMock.expectOne(`${baseUrl}/login/deuxieme-facteur`)
      .flush({ error: 'CODE_INVALIDE', message: 'Code incorrect.' }, { status: 401, statusText: 'Unauthorized' });

    expect(erreur).toBeTruthy();
    expect(service.isLoggedIn()).toBe(false);
    expect(moi.droits).not.toHaveBeenCalled();
  });

  it('renvoyerCode() envoie le défi et rend la nouvelle étape', () => {
    let etape: unknown;
    service.renvoyerCode('defi-1').subscribe(e => (etape = e));

    const req = httpMock.expectOne(`${baseUrl}/login/deuxieme-facteur/renvoyer`);
    expect(req.request.body).toEqual({ defi: 'defi-1' });
    req.flush(ETAPE);

    expect(etape).toEqual(ETAPE);
    expect(service.isLoggedIn()).toBe(false);
  });

  // ===============================
  // 🔹 MOT DE PASSE À CHANGER
  // ===============================

  it('mustChangePassword vient de la réponse de connexion', () => {
    connecter({ token: 'jeton-1', mustChangePassword: true });
    expect(service.getMustChangePassword()).toBe(true);
  });

  it('mustChangePassword vient aussi du compte (reprise de session)', () => {
    moi.droits.mockReturnValue(of({ ...DROITS, compte: { ...DROITS.compte, mustChangePassword: true } }));
    connecter();
    expect(service.getMustChangePassword()).toBe(true);
  });

  it('change-password envoie l’e-mail du compte, prend le nouveau jeton et recharge les droits', () => {
    connecter({ token: 'jeton-1', mustChangePassword: true });
    moi.droits.mockClear();

    service.changePassword('old', 'new', 'new').subscribe();

    const req = httpMock.expectOne(`${baseUrl}/login/change-password`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'test@mail.com', oldPassword: 'old', newPassword: 'new', confirmPassword: 'new',
    });
    req.flush({ message: 'ok', token: 'jeton-2' });

    expect(service.getToken()).toBe('jeton-2');
    expect(service.getMustChangePassword()).toBe(false);
    expect(moi.droits).toHaveBeenCalledTimes(1);
  });

  // ===============================
  // 🔹 RAFRAÎCHISSEMENT (cookie)
  // ===============================

  it('rafraichir() obtient un nouveau jeton par le cookie', () => {
    let jeton: string | null | undefined;
    service.rafraichir().subscribe(j => (jeton = j));

    const req = httpMock.expectOne(`${baseUrl}/login/rafraichir`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    req.flush({ token: 'jeton-r' });

    expect(jeton).toBe('jeton-r');
    expect(service.getToken()).toBe('jeton-r');
  });

  it('des rafraîchissements simultanés partagent une seule requête', () => {
    const recus: (string | null)[] = [];
    service.rafraichir().subscribe(j => recus.push(j));
    service.rafraichir().subscribe(j => recus.push(j));

    httpMock.expectOne(`${baseUrl}/login/rafraichir`).flush({ token: 'jeton-r' });

    expect(recus).toEqual(['jeton-r', 'jeton-r']);

    // Une fois terminé, un nouvel appel repart vers le serveur.
    service.rafraichir().subscribe();
    httpMock.expectOne(`${baseUrl}/login/rafraichir`).flush({ token: 'jeton-r2' });
    expect(service.getToken()).toBe('jeton-r2');
  });

  it('rafraîchissement refusé : null, session et droits oubliés, sans erreur', () => {
    connecter();
    let jeton: string | null | undefined = 'non émis';
    let erreur: unknown;
    service.rafraichir().subscribe({ next: j => (jeton = j), error: e => (erreur = e) });

    httpMock.expectOne(`${baseUrl}/login/rafraichir`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(jeton).toBeNull();
    expect(erreur).toBeUndefined();
    expect(service.isLoggedIn()).toBe(false);
    expect(droits.courant).toBeNull();
  });

  // ===============================
  // 🔹 REPRISE DE SESSION AU DÉMARRAGE
  // ===============================

  it('reprendreSession() : cookie valide ⇒ jeton puis droits', () => {
    let resultat: boolean | undefined;
    service.reprendreSession().subscribe(r => (resultat = r));
    httpMock.expectOne(`${baseUrl}/login/rafraichir`).flush({ token: 'jeton-r' });

    expect(resultat).toBe(true);
    expect(moi.droits).toHaveBeenCalledTimes(1);
    expect(service.isLoggedIn()).toBe(true);
  });

  it('reprendreSession() : pas de cookie ⇒ false, droits non demandés', () => {
    let resultat: boolean | undefined;
    service.reprendreSession().subscribe(r => (resultat = r));
    httpMock.expectOne(`${baseUrl}/login/rafraichir`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(resultat).toBe(false);
    expect(moi.droits).not.toHaveBeenCalled();
  });

  // ===============================
  // 🔹 DÉCONNEXION
  // ===============================

  it('deconnecter() révoque côté serveur, oublie jeton et droits, revient à l’accueil', () => {
    connecter();
    service.deconnecter();

    const req = httpMock.expectOne(`${baseUrl}/login/deconnexion`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    req.flush({});

    expect(service.getToken()).toBeNull();
    expect(droits.courant).toBeNull();
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('deconnecter(false) ne navigue pas, et une erreur serveur est ignorée', () => {
    connecter();
    service.deconnecter(false);
    httpMock.expectOne(`${baseUrl}/login/deconnexion`).flush({}, { status: 500, statusText: 'Erreur' });

    expect(service.isLoggedIn()).toBe(false);
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('fermer() oublie la session sans appel serveur', () => {
    connecter({ token: 'jeton-1', mustChangePassword: true });
    service.fermer();

    expect(service.isLoggedIn()).toBe(false);
    expect(service.getMustChangePassword()).toBe(false);
    expect(droits.courant).toBeNull();
    httpMock.expectNone(`${baseUrl}/login/deconnexion`);
  });
});
