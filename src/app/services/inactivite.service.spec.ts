import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';

import { InactiviteService } from './inactivite.service';
import { LoginService } from './login.service';
import { DroitsService } from './droits.service';

/** Déconnexion après inactivité (lot 1 / 1g, CDC §14). */
describe('InactiviteService', () => {
  let service: InactiviteService;
  let login: jest.Mocked<LoginService>;
  let droits: jest.Mocked<DroitsService>;
  let toastr: jest.Mocked<ToastrService>;

  const MINUTE = 60_000;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-09T08:00:00Z'));

    login = creerEspion<LoginService>('LoginService', ['isLoggedIn', 'deconnecter']);
    login.isLoggedIn.mockReturnValue(true);
    droits = creerEspion<DroitsService>('DroitsService', ['inactiviteMinutes']);
    droits.inactiviteMinutes.mockReturnValue(30);
    toastr = creerEspion<ToastrService>('ToastrService', ['info']);

    TestBed.configureTestingModule({
      providers: [
        { provide: LoginService, useValue: login },
        { provide: DroitsService, useValue: droits },
        { provide: ToastrService, useValue: toastr },
      ],
    });
    service = TestBed.inject(InactiviteService);
  });

  afterEach(() => jest.useRealTimers());

  it('ne ferme pas la session avant le délai', () => {
    const debut = Date.now();
    service.noterActivite(debut);

    service.verifier(debut + 29 * MINUTE);

    expect(login.deconnecter).not.toHaveBeenCalled();
  });

  it('ferme la session avec un message une fois le délai atteint', () => {
    const debut = Date.now();
    service.noterActivite(debut);

    service.verifier(debut + 30 * MINUTE);

    expect(toastr.info).toHaveBeenCalled();
    expect(login.deconnecter).toHaveBeenCalledTimes(1);
  });

  it('suit le délai du serveur (inactiviteMinutes)', () => {
    droits.inactiviteMinutes.mockReturnValue(5);
    const debut = Date.now();
    service.noterActivite(debut);

    service.verifier(debut + 5 * MINUTE);

    expect(login.deconnecter).toHaveBeenCalled();
  });

  it('hors session : ne déconnecte jamais et repart de zéro', () => {
    login.isLoggedIn.mockReturnValue(false);
    const debut = Date.now();
    service.noterActivite(debut);

    service.verifier(debut + 60 * MINUTE);
    expect(login.deconnecter).not.toHaveBeenCalled();

    // Connexion juste après : le compteur a été remis à l'heure de la vérification.
    login.isLoggedIn.mockReturnValue(true);
    service.verifier(debut + 61 * MINUTE);
    expect(login.deconnecter).not.toHaveBeenCalled();
  });

  it('demarrer() : une activité repousse l’échéance, la vérification par minute ferme ensuite', () => {
    service.demarrer();

    jest.advanceTimersByTime(20 * MINUTE);
    window.dispatchEvent(new Event('keydown'));

    jest.advanceTimersByTime(20 * MINUTE);
    expect(login.deconnecter).not.toHaveBeenCalled();

    jest.advanceTimersByTime(10 * MINUTE);
    expect(login.deconnecter).toHaveBeenCalled();
  });

  it('demarrer() deux fois n’installe qu’une vérification', () => {
    const espion = jest.spyOn(window, 'setInterval');
    service.demarrer();
    service.demarrer();
    expect(espion).toHaveBeenCalledTimes(1);
    espion.mockRestore();
  });
});
