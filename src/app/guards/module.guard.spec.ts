import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { LoginService } from '../services/login.service';
import { aLeDroit, droitsPourUrl, moduleGuard } from './module.guard';

describe('moduleGuard', () => {
  let login: jasmine.SpyObj<LoginService>;

  beforeEach(() => {
    login = jasmine.createSpyObj('LoginService', ['getUserRole', 'getUserPermissions', 'accesRh']);
    login.getUserRole.and.returnValue('SUPERVISEUR');
    login.getUserPermissions.and.returnValue({} as any);
    login.accesRh.and.returnValue(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: LoginService, useValue: login },
        { provide: Router, useValue: { createUrlTree: (c: any[]) => ({ commands: c } as unknown as UrlTree) } },
      ],
    });
  });

  const executer = (url: string) => TestBed.runInInjectionContext(
    () => moduleGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));

  it('retient le préfixe le plus long', () => {
    expect(droitsPourUrl('/admin/stock-v2/valorisation-financiere/marges')).toEqual(['stock.marges']);
    expect(droitsPourUrl('/admin/stock-v2/autre-ecran')).toEqual(['stock.*']);
    expect(droitsPourUrl('/admin/rh/temps-et-presences/conges/mes-demandes')).toBeNull();
    expect(droitsPourUrl('/admin/page-par-defaut-apres-login')).toBeNull();
  });

  it('laisse passer une route non gardée (libre-service congés)', () => {
    expect(executer('/admin/rh/temps-et-presences/conges/mes-demandes')).toBeTrue();
  });

  it('redirige sans le drapeau', () => {
    login.getUserPermissions.and.returnValue({ stock: { catalogue: true } } as any);
    expect(executer('/admin/stock-v2/valorisation-financiere/marges') as any)
      .toEqual({ commands: ['/admin/page-par-defaut-apres-login'] } as any);
  });

  it('accepte avec le drapeau', () => {
    login.getUserPermissions.and.returnValue({ stock: { marges: true } } as any);
    expect(executer('/admin/stock-v2/valorisation-financiere/marges')).toBeTrue();
  });

  it('SUPERADMIN passe partout', () => {
    login.getUserRole.and.returnValue('SUPERADMIN');
    expect(executer('/admin/gestion-privilege')).toBeTrue();
  });

  it('les drapeaux rh passent par accesRh (rôle RH, ancien booléen)', () => {
    login.accesRh.and.callFake((f: string) => f === 'calculBulletin');
    expect(aLeDroit(login, 'rh.calculBulletin')).toBeTrue();
    expect(aLeDroit(login, 'rh.declarations')).toBeFalse();
  });
});
