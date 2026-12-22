import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { FormulaireCategorieComponent, premierDuMois } from './formulaire-categorie.component';
import { GrilleSalarialeService } from '../../../../../services/grille-salariale.service';
import { DroitsService } from '../../../../../services/droits.service';
import { CategorieProfessionnelle } from '../../../../../models/grille-salariale.model';

const GRILLE: CategorieProfessionnelle = {
  id: 'g1', code: 'E2E-GRILLE', libelle: 'Grille essai', salaireBase: 150000, regimeIpres: 'REGIME_GENERAL',
  primes: [{ libelle: 'Transport', montant: 20000, imposable: false, soumiseIpres: false, soumiseCss: false }],
  indemnites: [], prets: [], avancesSurSalaire: [{ libelle: 'Avance', montant: 10000, dureeMois: 2 }], retenues: [],
  actif: true, version: 3, dateEffetEnVigueur: '2026-01-01', prochaineDateEffet: '2099-01-01',
  versions: [
    { numero: 1, dateEffet: '2026-01-01', salaireBase: 150000, enVigueur: true, motif: 'Création de la grille' },
    { numero: 2, dateEffet: '2099-01-01', salaireBase: 160000, enVigueur: false, motif: 'Revalorisation prévue' },
  ],
};

const copie = (g: CategorieProfessionnelle): CategorieProfessionnelle => JSON.parse(JSON.stringify(g)) as CategorieProfessionnelle;

/** Grille des salaires (lot 1 / 1f) : rémunération en versions datées, jamais modifiée par le PUT. */
describe('FormulaireCategorieComponent', () => {
  let service: jest.Mocked<Pick<GrilleSalarialeService, 'getById' | 'creer' | 'modifier' | 'programmerVersion' | 'annulerVersion'>>;
  let dialog: { open: jest.Mock };
  let router: { navigate: jest.Mock };

  function creer(id: string | null, sensible = true): FormulaireCategorieComponent {
    service = {
      getById: jest.fn(() => of(copie(GRILLE))),
      creer: jest.fn(() => of(GRILLE)),
      modifier: jest.fn(() => of(GRILLE)),
      programmerVersion: jest.fn(() => of(GRILLE)),
      annulerVersion: jest.fn(() => of(GRILLE)),
    } as never;
    dialog = { open: jest.fn(() => ({ afterClosed: () => of({ motif: 'Revalorisation reportée' }) })) };
    router = { navigate: jest.fn() };
    TestBed.configureTestingModule({
      imports: [FormulaireCategorieComponent],
      providers: [
        { provide: GrilleSalarialeService, useValue: service },
        { provide: DroitsService, useValue: { peut: jest.fn(() => true), sensible: jest.fn(() => sensible) } },
        { provide: MatDialog, useValue: dialog },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
        { provide: Router, useValue: router },
        { provide: ToastrService, useValue: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } },
      ],
    });
    TestBed.overrideComponent(FormulaireCategorieComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(FormulaireCategorieComponent).componentInstance;
    c.ngOnInit();
    return c;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('création : la rémunération forme la première version, au 1er du mois choisi', () => {
    const c = creer(null);
    c.form.patchValue({ code: 'NOUV', libelle: 'Nouvelle', salaireBase: 120000 });
    c.versionForm.patchValue({ mois: '2099-03' });
    c.soumettre();
    const envoye = service.creer.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(envoye['dateEffet']).toBe('2099-03-01');
    expect(envoye['salaireBase']).toBe(120000);
    expect('actif' in envoye).toBe(false);
    expect('avancesSurSalaire' in envoye).toBe(true);
  });

  it('modification : le PUT n\'envoie ni salaire, ni primes, ni indemnités, et porte la version', () => {
    const c = creer('g1');
    expect(c.form.get('salaireBase')?.disabled).toBe(true);
    expect(c.form.get('primes')?.disabled).toBe(true);
    expect(c.avances.length).toBe(1);
    c.form.patchValue({ libelle: 'Grille renommée' });
    c.soumettre();
    const [id, envoye] = service.modifier.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(id).toBe('g1');
    expect(envoye['libelle']).toBe('Grille renommée');
    expect(envoye['version']).toBe(3);
    expect('salaireBase' in envoye).toBe(false);
    expect('primes' in envoye).toBe(false);
    expect('indemnites' in envoye).toBe(false);
    expect(envoye['avancesSurSalaire']).toEqual([{ libelle: 'Avance', montant: 10000, dureeMois: 2 }]);
  });

  it('programmer une version : 1er du mois, rémunération saisie et motif ; motif trop court refusé', () => {
    const c = creer('g1');
    c.preparerVersion();
    expect(c.form.get('salaireBase')?.enabled).toBe(true);
    c.form.patchValue({ salaireBase: 175000 });
    c.versionForm.patchValue({ mois: '2099-06', motif: 'court' });
    c.programmerVersion();
    expect(service.programmerVersion).not.toHaveBeenCalled();

    c.versionForm.patchValue({ motif: 'Revalorisation de juin' });
    c.programmerVersion();
    expect(service.programmerVersion).toHaveBeenCalledWith('g1', {
      dateEffet: '2099-06-01', salaireBase: 175000, primes: GRILLE.primes, indemnites: [], motif: 'Revalorisation de juin',
    });
  });

  it('le message du serveur est affiché (409 VERSION_EN_VIGUEUR, 422 date passée…)', () => {
    const c = creer('g1');
    service.programmerVersion.mockReturnValue(throwError(() => ({ error: { message: 'Une version prend déjà effet le 2099-06-01' } })));
    c.preparerVersion();
    c.versionForm.patchValue({ mois: '2099-06', motif: 'Revalorisation de juin' });
    c.programmerVersion();
    expect(c.erreurServeur).toContain('Une version prend déjà effet');
  });

  it('seule une version future, non annulée, s\'annule ; le motif du dialogue est envoyé', () => {
    const c = creer('g1');
    const [v2, v1] = c.versionsTriees;
    expect(v2.numero).toBe(2);
    expect(c.versionAnnulable(v1)).toBe(false);
    expect(c.versionAnnulable(v2)).toBe(true);
    expect(c.versionAnnulable({ ...v2, annulee: true })).toBe(false);
    c.annulerVersion(v2);
    expect(service.annulerVersion).toHaveBeenCalledWith('g1', 2, 'Revalorisation reportée');
  });

  it('salaire masqué (sans SALAIRES) : la rémunération reste verrouillée, même en préparation', () => {
    const c = creer('g1');
    // Le serveur masque : salaire nul + `_masques`.
    service.getById.mockReturnValue(of({ ...copie(GRILLE), salaireBase: null as never, _masques: ['salaireBase'] }));
    c.ngOnInit();
    expect(c.salaireMasque).toBe(true);
    c.preparerVersion();
    expect(c.form.get('salaireBase')?.disabled).toBe(true);
  });

  it('premierDuMois', () => {
    expect(premierDuMois('2027-02')).toBe('2027-02-01');
  });
});
