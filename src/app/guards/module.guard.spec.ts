import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { LoginService } from '../services/login.service';
import { aLeDroit, droitsPourUrl, moduleGuard } from './module.guard';

describe('moduleGuard', () => {
  let login: jest.Mocked<LoginService>;

  beforeEach(() => {
    login = creerEspion('LoginService', ['getUserRole', 'getUserPermissions', 'accesRh']);
    login.getUserRole.mockReturnValue('SUPERVISEUR');
    login.getUserPermissions.mockReturnValue({} as never);
    login.accesRh.mockReturnValue(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: LoginService, useValue: login },
        { provide: Router, useValue: { createUrlTree: (c: unknown[]) => ({ commands: c } as unknown as UrlTree) } },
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
    expect(executer('/admin/rh/temps-et-presences/conges/mes-demandes')).toBe(true);
  });

  it('redirige sans le drapeau', () => {
    login.getUserPermissions.mockReturnValue({ stock: { catalogue: true } } as never);
    expect(executer('/admin/stock-v2/valorisation-financiere/marges'))
      .toEqual({ commands: ['/admin/page-par-defaut-apres-login'] } as never);
  });

  it('accepte avec le drapeau', () => {
    login.getUserPermissions.mockReturnValue({ stock: { marges: true } } as never);
    expect(executer('/admin/stock-v2/valorisation-financiere/marges')).toBe(true);
  });

  it('SUPERADMIN passe partout', () => {
    login.getUserRole.mockReturnValue('SUPERADMIN');
    expect(executer('/admin/gestion-privilege')).toBe(true);
  });

  it('les drapeaux rh passent par accesRh (rôle RH, ancien booléen)', () => {
    login.accesRh.mockImplementation((f: string) => f === 'calculBulletin');
    expect(aLeDroit(login, 'rh.calculBulletin')).toBe(true);
    expect(aLeDroit(login, 'rh.declarations')).toBe(false);
  });
});
