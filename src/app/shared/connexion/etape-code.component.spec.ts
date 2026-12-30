import { ComponentFixture, TestBed, fakeAsync } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { EtapeCodeComponent, messageErreurCode } from './etape-code.component';

/** Délai de départ du paramètre daté `securite.deuxiemeFacteur.delaiRenvoiSecondes`. */
const DELAI_RENVOI_SECONDES = 60;
import { EtapeDeuxiemeFacteur, LoginService } from '../../services/login.service';

/** Étape du second facteur (lot 1 / 1k) : code, renvoi avec compte à rebours, erreurs. */
describe('EtapeCodeComponent', () => {
  let fixture: ComponentFixture<EtapeCodeComponent>;
  let component: EtapeCodeComponent;
  let login: { verifierCode: jest.Mock; renvoyerCode: jest.Mock };

  const ETAPE: EtapeDeuxiemeFacteur = {
    deuxiemeFacteurRequis: true, defi: 'defi-1', telephoneMasque: '+221 •• ••• •• 34', expireDansSecondes: 300, delaiRenvoiSecondes: DELAI_RENVOI_SECONDES,
  };
  const erreur = (status: number, code: string, message = 'msg serveur') =>
    new HttpErrorResponse({ status, error: { error: code, message } });
  const el = (id: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(async () => {
    login = { verifierCode: jest.fn(), renvoyerCode: jest.fn() };
    await TestBed.configureTestingModule({
      imports: [EtapeCodeComponent],
      providers: [{ provide: LoginService, useValue: login }],
    }).compileComponents();
    fixture = TestBed.createComponent(EtapeCodeComponent);
    component = fixture.componentInstance;
    component.etape = { ...ETAPE };
  });

  afterEach(() => fixture.destroy());

  it('affiche le numéro masqué et n’accepte que 6 chiffres', fakeAsync(() => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('+221 •• ••• •• 34');

    component.code = '12345';
    expect(component.codeValide()).toBe(false);
    component.code = '12a456';
    expect(component.codeValide()).toBe(false);
    component.code = ' 123456 ';
    expect(component.codeValide()).toBe(true);
    fixture.destroy();
  }));

  it('code juste : émet la session ouverte', fakeAsync(() => {
    fixture.detectChanges();
    login.verifierCode.mockReturnValue(of({ token: 'jeton' }));
    const connecte = jest.fn();
    component.connecte.subscribe(connecte);

    component.code = '123456';
    component.valider();

    expect(login.verifierCode).toHaveBeenCalledWith('defi-1', '123456');
    expect(connecte).toHaveBeenCalledWith({ token: 'jeton' });
    fixture.destroy();
  }));

  it('code faux : message affiché, l’étape continue', fakeAsync(() => {
    fixture.detectChanges();
    login.verifierCode.mockReturnValue(throwError(() => erreur(401, 'CODE_INVALIDE')));
    const abandon = jest.fn();
    component.abandon.subscribe(abandon);

    component.code = '000000';
    component.valider();
    fixture.detectChanges();

    expect(el('connexion-code-erreur')?.textContent).toContain('Code incorrect');
    expect(abandon).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it.each(['COMPTE_VERROUILLE', 'CODE_EXPIRE', 'DEFI_INVALIDE'])('%s : l’étape se termine avec un message', (code: string) => {
    fakeAsync(() => {
      fixture.detectChanges();
      login.verifierCode.mockReturnValue(throwError(() => erreur(code === 'COMPTE_VERROUILLE' ? 423 : 401, code)));
      const abandon = jest.fn();
      component.abandon.subscribe(abandon);

      component.code = '000000';
      component.valider();

      expect(abandon).toHaveBeenCalledWith(expect.any(String));
      fixture.destroy();
    })();
  });

  it('renvoi bloqué pendant le compte à rebours, puis permis', () => {
    jest.useFakeTimers();
    fixture.detectChanges();
    expect((el('connexion-code-renvoyer') as HTMLButtonElement).disabled).toBe(true);
    expect(component.attente()).toBe(DELAI_RENVOI_SECONDES);

    jest.advanceTimersByTime(DELAI_RENVOI_SECONDES * 1000);
    fixture.detectChanges();
    expect(component.attente()).toBe(0);
    expect((el('connexion-code-renvoyer') as HTMLButtonElement).disabled).toBe(false);

    login.renvoyerCode.mockReturnValue(of({ ...ETAPE, defi: 'defi-2', telephoneMasque: '+221 •• ••• •• 99' }));
    component.renvoyer();

    expect(login.renvoyerCode).toHaveBeenCalledWith('defi-1');
    expect(component.etape.defi).toBe('defi-2');
    expect(component.telephone()).toBe('+221 •• ••• •• 99');
    expect(component.attente()).toBe(DELAI_RENVOI_SECONDES);
    fixture.destroy();
    jest.useRealTimers();
  });

  it('compte à rebours réglé sur le délai annoncé par le serveur, à chaque étape', () => {
    jest.useFakeTimers();
    component.etape = { ...ETAPE, delaiRenvoiSecondes: 3 };
    fixture.detectChanges();
    expect(component.attente()).toBe(3);

    jest.advanceTimersByTime(3000);
    fixture.detectChanges();
    expect((el('connexion-code-renvoyer') as HTMLButtonElement).disabled).toBe(false);

    login.renvoyerCode.mockReturnValue(of({ ...ETAPE, defi: 'defi-2', delaiRenvoiSecondes: 5 }));
    component.renvoyer();
    expect(component.attente()).toBe(5);
    fixture.destroy();
    jest.useRealTimers();
  });

  it('délai annoncé nul : renvoi permis tout de suite, sans minuterie', () => {
    jest.useFakeTimers();
    component.etape = { ...ETAPE, delaiRenvoiSecondes: 0 };
    fixture.detectChanges();
    expect(component.attente()).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
    expect((el('connexion-code-renvoyer') as HTMLButtonElement).disabled).toBe(false);
    fixture.destroy();
    jest.useRealTimers();
  });

  it('renvoi refusé par le serveur (429) : message, l’étape continue', () => {
    jest.useFakeTimers();
    fixture.detectChanges();
    jest.advanceTimersByTime(DELAI_RENVOI_SECONDES * 1000);
    login.renvoyerCode.mockReturnValue(throwError(() => erreur(429, 'ENVOIS_LIMITES', 'Trop d’envois.')));

    component.renvoyer();

    expect(component.erreur()).toBe('Trop d’envois.');
    fixture.destroy();
    jest.useRealTimers();
  });

  it('messageErreurCode : messages par code d’erreur', () => {
    expect(messageErreurCode(erreur(401, 'CODE_INVALIDE'))).toContain('Code incorrect');
    expect(messageErreurCode(erreur(503, 'SMS_INDISPONIBLE'))).toContain('SMS');
    expect(messageErreurCode(new HttpErrorResponse({ status: 0 }))).toContain('Réessayez');
  });
});
