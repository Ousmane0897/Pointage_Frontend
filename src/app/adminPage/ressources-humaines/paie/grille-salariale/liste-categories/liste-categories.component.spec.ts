import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { ListeCategoriesComponent } from './liste-categories.component';
import { GrilleSalarialeService } from '../../../../../services/grille-salariale.service';
import { DroitsService } from '../../../../../services/droits.service';
import { CategorieProfessionnelle } from '../../../../../models/grille-salariale.model';

const GRILLE: CategorieProfessionnelle = {
  id: 'g1', code: 'E2E-GRILLE', libelle: 'Grille essai', salaireBase: 150000, regimeIpres: 'REGIME_GENERAL',
  primes: [], indemnites: [], actif: true,
};

/** Grille des salaires (1f) : désactivation motivée en TOUT, plus de suppression. */
describe('ListeCategoriesComponent', () => {
  let service: { lister: jest.Mock; desactiver: jest.Mock; reactiver: jest.Mock };
  let toastr: { success: jest.Mock; error: jest.Mock };
  let dialog: { open: jest.Mock };

  function creer(tout: boolean): ListeCategoriesComponent {
    service = {
      lister: jest.fn(() => of([GRILLE])),
      desactiver: jest.fn(() => of({ ...GRILLE, actif: false })),
      reactiver: jest.fn(() => of(GRILLE)),
    };
    toastr = { success: jest.fn(), error: jest.fn() };
    dialog = { open: jest.fn(() => ({ afterClosed: () => of({ motif: 'Grille remplacée par la nouvelle' }) })) };
    TestBed.configureTestingModule({
      imports: [ListeCategoriesComponent],
      providers: [
        { provide: GrilleSalarialeService, useValue: service },
        { provide: DroitsService, useValue: { peut: jest.fn((_c: string, n?: string) => n !== 'TOUT' || tout) } },
        { provide: MatDialog, useValue: dialog },
        { provide: Router, useValue: { navigate: jest.fn() } },
        { provide: ToastrService, useValue: toastr },
      ],
    });
    TestBed.overrideComponent(ListeCategoriesComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(ListeCategoriesComponent).componentInstance;
    c.ngOnInit();
    return c;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('désactiver demande un motif et l\'envoie ; le droit TOUT est requis', () => {
    expect(creer(false).peutDesactiver).toBe(false);
    TestBed.resetTestingModule();
    const c = creer(true);
    expect(c.peutDesactiver).toBe(true);
    c.desactiver(GRILLE);
    expect(service.desactiver).toHaveBeenCalledWith('g1', 'Grille remplacée par la nouvelle');
    expect(toastr.success).toHaveBeenCalled();
  });

  it('409 GRILLE_UTILISEE : le message du serveur est affiché', () => {
    const c = creer(true);
    service.desactiver.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { error: 'GRILLE_UTILISEE', message: '2 employés actifs sont rattachés à cette grille.' },
    })));
    c.desactiver(GRILLE);
    expect(toastr.error).toHaveBeenCalledWith(expect.stringContaining('2 employés actifs'));
  });

  it('réactiver', () => {
    const c = creer(true);
    c.reactiver({ ...GRILLE, actif: false });
    expect(service.reactiver).toHaveBeenCalledWith('g1');
  });
});
