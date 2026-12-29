import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';

import { MonTelephoneSecuriteComponent } from './mon-telephone-securite.component';
import { MoiService } from '../../api/services/moi.service';

/** Mon numéro de sécurité (lot 1 / 1k) : sans fournisseur (200) et avec vérification par SMS (202). */
describe('MonTelephoneSecuriteComponent', () => {
  let fixture: ComponentFixture<MonTelephoneSecuriteComponent>;
  let component: MonTelephoneSecuriteComponent;
  let moi: Record<string, jest.Mock>;
  let toastr: { success: jest.Mock };

  beforeEach(async () => {
    moi = {
      lireMonTelephoneSecurite: jest.fn().mockReturnValue(of({ telephoneMasque: null, doubleAuthentificationExigee: true, verificationParSms: false })),
      changerMonTelephoneSecurite$Response: jest.fn(),
      verifierMonTelephoneSecurite: jest.fn(),
    };
    toastr = { success: jest.fn() };
    await TestBed.configureTestingModule({
      imports: [MonTelephoneSecuriteComponent],
      providers: [{ provide: MoiService, useValue: moi }, { provide: ToastrService, useValue: toastr }],
    }).compileComponents();
    fixture = TestBed.createComponent(MonTelephoneSecuriteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('sans fournisseur : enregistré directement (200)', () => {
    moi['changerMonTelephoneSecurite$Response'].mockReturnValue(of({ status: 200, body: { telephoneMasque: '+221 •• ••• •• 67' } }));
    component.telephone = '+221771234567';
    component.motDePasse = 'secret';

    component.enregistrer();

    expect(moi['changerMonTelephoneSecurite$Response']).toHaveBeenCalledWith({ body: { telephone: '+221771234567', motDePasse: 'secret' } });
    expect(component.etat()?.telephoneMasque).toBe('+221 •• ••• •• 67');
    expect(component.motDePasse).toBe('');
    expect(toastr.success).toHaveBeenCalled();
  });

  it('avec fournisseur : 202, puis code vérifié', () => {
    moi['changerMonTelephoneSecurite$Response'].mockReturnValue(of({ status: 202, body: { defi: 'd1', telephoneMasque: '+221 •• ••• •• 67', expireDansSecondes: 300 } }));
    moi['verifierMonTelephoneSecurite'].mockReturnValue(of({ telephoneMasque: '+221 •• ••• •• 67' }));
    component.telephone = '+221771234567';
    component.motDePasse = 'secret';

    component.enregistrer();
    expect(component.etape()?.defi).toBe('d1');
    expect(toastr.success).not.toHaveBeenCalled();

    component.code = '123456';
    component.verifier();

    expect(moi['verifierMonTelephoneSecurite']).toHaveBeenCalledWith({ body: { defi: 'd1', code: '123456' } });
    expect(component.etape()).toBeNull();
    expect(toastr.success).toHaveBeenCalled();
  });

  it('mot de passe faux : message du serveur', () => {
    moi['changerMonTelephoneSecurite$Response'].mockReturnValue(throwError(() =>
      new HttpErrorResponse({ status: 400, error: { error: 'MOT_DE_PASSE_INCORRECT', message: 'Mot de passe incorrect.' } })));
    component.telephone = '+221771234567';
    component.motDePasse = 'faux';

    component.enregistrer();

    expect(component.erreur()).toContain('Mot de passe incorrect');
  });
});
