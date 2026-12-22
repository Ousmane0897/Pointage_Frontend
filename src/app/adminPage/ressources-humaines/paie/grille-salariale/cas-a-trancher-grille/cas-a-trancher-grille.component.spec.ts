import { creerEspion } from '../../../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../../lucide-icons';
import { CasATrancherGrilleComponent } from './cas-a-trancher-grille.component';
import { PaieService } from '../../../../../api/services/paie.service';
import { DroitsService } from '../../../../../services/droits.service';
import { RapprochementGrilleDto } from '../../../../../api/models/rapprochement-grille-dto';

const RIB: RapprochementGrilleDto = {
  id: 'r1', champ: 'rib', valeur: 'SN012 0001', grilleCode: 'E2E-GRILLE-REPRISE', grilleLibelle: 'Grille reprise',
  employes: [{ id: 'e1', matricule: 'E2E-P01', prenom: 'Awa', nom: 'Essai' }], actionsPermises: ['EMPLOYE', 'IGNORER'],
  statut: 'A_TRAITER', version: 1,
};
const IPRES_MASQUE = {
  id: 'r2', champ: 'numeroIpres', valeur: undefined, grilleCode: 'E2E-GRILLE-REPRISE', actionsPermises: ['EMPLOYEUR', 'IGNORER'],
  statut: 'A_TRAITER', _masques: ['valeur'],
} as RapprochementGrilleDto;

/** Champs de paie des grilles (lot 1 / 1f) : rien sans décision, actions rendues par le serveur. */
describe('CasATrancherGrilleComponent', () => {
  let fixture: ComponentFixture<CasATrancherGrilleComponent>;
  let api: jest.Mocked<PaieService>;

  beforeEach(async () => {
    api = creerEspion<PaieService>('PaieService', ['listerRapprochementsGrille', 'deciderRapprochementGrille']);
    api.listerRapprochementsGrille.mockReturnValue(of([RIB, IPRES_MASQUE]));
    api.deciderRapprochementGrille.mockReturnValue(of(RIB));
    const droits = creerEspion<DroitsService>('DroitsService', ['peut']);
    droits.peut.mockReturnValue(true);
    await TestBed.configureTestingModule({
      imports: [CasATrancherGrilleComponent],
      providers: [
        LucideIconsProvider,
        { provide: PaieService, useValue: api },
        { provide: DroitsService, useValue: droits },
        { provide: ToastrService, useValue: { success: jest.fn(), error: jest.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CasATrancherGrilleComponent);
    fixture.detectChanges();
  });

  it('liste : champ, valeur (masquée sans SALAIRES) et employés rattachés', () => {
    const c = fixture.componentInstance;
    expect(fixture.nativeElement.querySelectorAll('[data-testid="cas-grille-ligne"]').length).toBe(2);
    expect(c.champ(RIB)).toBe('RIB');
    expect(c.valeur(IPRES_MASQUE)).toBe('— masqué —');
    expect(c.employes(RIB)).toBe('E2E-P01 Awa Essai');
  });

  it('seules les actions permises par le serveur sont offertes ; décision motivée avec la version', () => {
    const c = fixture.componentInstance;
    c.ouvrir(RIB);
    expect(c.actions(RIB)).toEqual(['EMPLOYE', 'IGNORER']);
    expect(c.decision.action).toBe('EMPLOYE');
    c.decision.motif = 'RIB de la seule salariée';
    c.decider();
    expect(api.deciderRapprochementGrille).toHaveBeenCalledWith({
      id: 'r1', body: { action: 'EMPLOYE', motif: 'RIB de la seule salariée', version: 1 },
    });
  });

  it('409 CONFLIT_CHAMP : le message du serveur est affiché', () => {
    api.deciderRapprochementGrille.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { error: 'CONFLIT_CHAMP', message: 'La fiche porte déjà un RIB différent.' },
    })));
    const c = fixture.componentInstance;
    c.ouvrir(RIB);
    c.decision.motif = 'RIB de la seule salariée';
    c.decider();
    expect(c.erreurDecision).toContain('déjà un RIB');
  });
});
