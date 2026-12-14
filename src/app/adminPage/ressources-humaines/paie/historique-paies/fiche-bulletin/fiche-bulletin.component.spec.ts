import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../lucide-icons';
import { FicheBulletinComponent } from './fiche-bulletin.component';
import { PaieService } from '../../../../../api/services/paie.service';
import { BulletinPaieService } from '../../../../../services/bulletin-paie.service';
import { BulletinPdfService } from '../../../../../services/bulletin-pdf.service';
import { BulletinPaie } from '../../../../../models/bulletin-paie.model';

/**
 * Lot 1 / 1d-2 : le bulletin change de statut par ses routes (valider, payer, annuler) ; la
 * validation n'envoie que le commentaire, le validateur est le compte connecté.
 */
describe('FicheBulletinComponent', () => {
  let paie: jest.Mocked<PaieService>;
  let composant: FicheBulletinComponent;

  beforeEach(() => {
    paie = creerEspion<PaieService>('PaieService', ['validerBulletin', 'payerBulletin', 'annulerBulletin']);
    paie.validerBulletin.mockReturnValue(of({ id: 'b1', statut: 'VALIDE', validateurNom: 'Ndeye Sarr' }));
    paie.payerBulletin.mockReturnValue(of({ id: 'b1', statut: 'PAYE' }));
    TestBed.configureTestingModule({
      imports: [FicheBulletinComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
        { provide: PaieService, useValue: paie },
        { provide: BulletinPaieService, useValue: creerEspion('BulletinPaieService', ['getById', 'getByEmploye']) },
        { provide: BulletinPdfService, useValue: creerEspion('BulletinPdfService', ['telechargerBulletin']) },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    });
    composant = TestBed.createComponent(FicheBulletinComponent).componentInstance;
  });

  it('propose les actions permises par le statut', () => {
    composant.bulletin = { id: 'b1', statut: 'BROUILLON' } as BulletinPaie;
    expect(composant.actions).toEqual(['VALIDER', 'ANNULER']);
    composant.bulletin = { id: 'b1', statut: 'VALIDE' } as BulletinPaie;
    expect(composant.actions).toEqual(['PAYER', 'ANNULER']);
    composant.bulletin = { id: 'b1', statut: 'ANNULE' } as BulletinPaie;
    expect(composant.actions).toEqual([]);
  });

  it('valide par PUT /valider avec le seul commentaire', () => {
    composant.bulletin = { id: 'b1', statut: 'BROUILLON' } as BulletinPaie;
    composant.commentaire = '  RAS  ';
    composant.executer('VALIDER');
    expect(paie.validerBulletin).toHaveBeenCalledWith({ id: 'b1', body: { commentaire: 'RAS' } });
    expect(composant.bulletin?.statut).toBe('VALIDE');
    expect(composant.bulletin?.validateurNom).toBe('Ndeye Sarr');
  });

  it('marque payé par PUT /payer', () => {
    composant.bulletin = { id: 'b1', statut: 'VALIDE' } as BulletinPaie;
    composant.executer('PAYER');
    expect(paie.payerBulletin).toHaveBeenCalledWith({ id: 'b1' });
  });
});
