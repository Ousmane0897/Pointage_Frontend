import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DroitsService, auMoins } from './droits.service';
import { MoiService } from '../api/services/moi.service';
import { MoiDroitsDto } from '../api/models/moi-droits-dto';

/** Droits du compte connecté (lot 1 / 1g), lus dans `GET /api/moi/droits`. */
describe('DroitsService', () => {
  let service: DroitsService;
  let moi: { droits: jest.Mock };

  const DROITS: MoiDroitsDto = {
    compte: { email: ' DG@Exemple.TEST ', nomComplet: 'Awa Ndiaye', profils: ['DIRECTION', 'ADMIN'] },
    droits: {
      'stock.catalogue': 'LECTURE',
      'stock.bonsSortie': 'VALIDATION',
      'terrain.alertes': 'SAISIE',
      'rh.sanctions': 'AUCUN',
    },
    sensibles: ['SALAIRES', 'EXPORTER'],
    inactiviteMinutes: 20,
  };

  beforeEach(() => {
    moi = { droits: jest.fn().mockReturnValue(of(DROITS)) };
    TestBed.configureTestingModule({ providers: [{ provide: MoiService, useValue: moi }] });
    service = TestBed.inject(DroitsService);
  });

  it('auMoins : ordre AUCUN < LECTURE < SAISIE < VALIDATION < TOUT, AUCUN jamais suffisant', () => {
    expect(auMoins('SAISIE', 'LECTURE')).toBe(true);
    expect(auMoins('VALIDATION', 'VALIDATION')).toBe(true);
    expect(auMoins('SAISIE', 'VALIDATION')).toBe(false);
    expect(auMoins('TOUT', 'VALIDATION')).toBe(true);
    expect(auMoins(undefined, 'LECTURE')).toBe(false);
    expect(auMoins('AUCUN', 'AUCUN')).toBe(false);
  });

  it('charge les droits puis répond par niveau', () => {
    let recu: MoiDroitsDto | null | undefined;
    service.charger().subscribe(d => (recu = d));

    expect(recu).toEqual(DROITS);
    expect(service.niveau('stock.bonsSortie')).toBe('VALIDATION');
    expect(service.niveau('inconnu')).toBe('AUCUN');
    expect(service.peut('stock.catalogue')).toBe(true);
    expect(service.peut('stock.catalogue', 'SAISIE')).toBe(false);
    expect(service.peut('stock.bonsSortie', 'VALIDATION')).toBe(true);
    expect(service.peut('stock.bonsSortie', 'TOUT')).toBe(false);
    expect(service.peut('rh.sanctions')).toBe(false);
  });

  it('joker module.* : au moins une sous-rubrique du module au niveau demandé', () => {
    service.charger().subscribe();
    expect(service.peut('stock.*')).toBe(true);
    expect(service.peut('stock.*', 'VALIDATION')).toBe(true);
    expect(service.peut('stock.*', 'TOUT')).toBe(false);
    expect(service.peut('rh.*')).toBe(false);
    // Le préfixe s'arrête au point : `terrain.*` ne capte pas un module « terrainX ».
    expect(service.peut('terrai.*')).toBe(false);
  });

  it('peutUnParmi, droits sensibles, identité et délai d’inactivité', () => {
    service.charger().subscribe();
    expect(service.peutUnParmi(['rh.sanctions', 'terrain.alertes'], 'SAISIE')).toBe(true);
    expect(service.peutUnParmi(['rh.sanctions', 'stock.catalogue'], 'SAISIE')).toBe(false);
    expect(service.sensible('SALAIRES')).toBe(true);
    expect(service.sensible('PRIX_ACHAT')).toBe(false);
    expect(service.email()).toBe('dg@exemple.test');
    expect(service.nomComplet()).toBe('Awa Ndiaye');
    expect(service.libelleProfils()).toBe('DIRECTION, ADMIN');
    expect(service.inactiviteMinutes()).toBe(20);
  });

  it('hors session : aucun droit, valeurs par défaut', () => {
    let charges: boolean | undefined;
    service.charges$.subscribe(c => (charges = c));

    expect(charges).toBe(false);
    expect(service.peut('stock.catalogue')).toBe(false);
    expect(service.peut('stock.*')).toBe(false);
    expect(service.sensible('SALAIRES')).toBe(false);
    expect(service.email()).toBeNull();
    expect(service.libelleProfils()).toBe('');
    expect(service.inactiviteMinutes()).toBe(30);
  });

  it('échec de GET /api/moi/droits : session sans droit, sans erreur', () => {
    service.charger().subscribe();
    moi.droits.mockReturnValue(throwError(() => ({ status: 401 })));

    let recu: MoiDroitsDto | null | undefined = DROITS;
    let erreur: unknown;
    service.charger().subscribe({ next: d => (recu = d), error: e => (erreur = e) });

    expect(recu).toBeNull();
    expect(erreur).toBeUndefined();
    expect(service.courant).toBeNull();
    expect(service.peut('stock.catalogue')).toBe(false);
  });

  it('vider() oublie les droits (déconnexion)', () => {
    service.charger().subscribe();
    service.vider();
    expect(service.courant).toBeNull();
    expect(service.peut('stock.bonsSortie')).toBe(false);
  });
});
