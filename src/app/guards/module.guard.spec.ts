import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { DroitsService } from '../services/droits.service';
import { MoiService } from '../api/services/moi.service';
import { MoiDroitsDto } from '../api/models/moi-droits-dto';
import { droitsPourUrl, moduleGuard } from './module.guard';

describe('moduleGuard', () => {
  let droits: DroitsService;

  /** Droits du compte connecté, tels que renvoyés par `GET /api/moi/droits` (lot 1 / 1g). */
  const avecDroits = (d: MoiDroitsDto['droits']) => droits.droits$.next({ droits: d });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MoiService, useValue: { droits: jest.fn() } },
        { provide: Router, useValue: { createUrlTree: (c: unknown[]) => ({ commands: c } as unknown as UrlTree) } },
      ],
    });
    droits = TestBed.inject(DroitsService);
    avecDroits({});
  });

  const executer = (url: string) => TestBed.runInInjectionContext(
    () => moduleGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));

  const REFUS = { commands: ['/admin/page-par-defaut-apres-login'] };

  it('retient le préfixe le plus long', () => {
    expect(droitsPourUrl('/admin/stock-v2/valorisation-financiere/marges')).toEqual(['stock.marges']);
    expect(droitsPourUrl('/admin/stock-v2/autre-ecran')).toEqual(['stock.*']);
    expect(droitsPourUrl('/admin/parametres/comptes')).toEqual(['parametres.utilisateurs']);
    expect(droitsPourUrl('/admin/parametres/autre')).toEqual(['parametres.*']);
    expect(droitsPourUrl('/admin/rh/temps-et-presences/conges/mes-demandes')).toBeNull();
    expect(droitsPourUrl('/admin/page-par-defaut-apres-login')).toBeNull();
  });

  it('ignore la chaîne de requête et le fragment', () => {
    expect(droitsPourUrl('/admin/stock-v2/valorisation-financiere/marges?mois=2026-12#haut'))
      .toEqual(['stock.marges']);
  });

  it('laisse passer une route non gardée (libre-service congés)', () => {
    expect(executer('/admin/rh/temps-et-presences/conges/mes-demandes')).toBe(true);
  });

  it('redirige sans le droit', () => {
    avecDroits({ 'stock.catalogue': 'TOUT' });
    expect(executer('/admin/stock-v2/valorisation-financiere/marges')).toEqual(REFUS as never);
  });

  it('redirige avec un niveau AUCUN', () => {
    avecDroits({ 'stock.marges': 'AUCUN' });
    expect(executer('/admin/stock-v2/valorisation-financiere/marges')).toEqual(REFUS as never);
  });

  it('accepte dès la LECTURE', () => {
    avecDroits({ 'stock.marges': 'LECTURE' });
    expect(executer('/admin/stock-v2/valorisation-financiere/marges')).toBe(true);
  });

  it('un seul des droits listés suffit', () => {
    avecDroits({ 'stock.workflowValidation': 'VALIDATION' });
    expect(executer('/admin/stock-v2/controle-mouvements/bons-entree/nouveau')).toBe(true);
  });

  it('joker module.* : une sous-rubrique du module suffit', () => {
    avecDroits({ 'terrain.materiel': 'LECTURE' });
    expect(executer('/admin/exploitation-v2/terrain/autre-ecran')).toBe(true);
    expect(executer('/admin/stock-v2/autre-ecran')).toEqual(REFUS as never);
  });

  it('droits non chargés (hors session) : refus sur toute route gardée', () => {
    droits.vider();
    expect(executer('/admin/parametres/comptes')).toEqual(REFUS as never);
  });

  it('plus de passe-droit : la Direction (LECTURE partout) n’ouvre pas les paramètres sans ADMIN', () => {
    // Remplace l'ancien test « SUPERADMIN passe partout » : seuls les niveaux comptent.
    avecDroits({ 'stock.catalogue': 'LECTURE', 'rh.dossierEmploye': 'LECTURE' });
    expect(executer('/admin/rh/gestion-du-personnel/dossier-employe')).toBe(true);
    expect(executer('/admin/parametres/profils')).toEqual(REFUS as never);
  });
});
