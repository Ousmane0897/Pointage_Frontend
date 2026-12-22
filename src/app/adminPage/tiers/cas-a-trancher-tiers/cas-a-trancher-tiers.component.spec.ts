import { creerEspion } from '../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../lucide-icons';
import { CasATrancherTiersComponent, actionsTiers } from './cas-a-trancher-tiers.component';
import { CommercialService } from '../../../api/services/commercial.service';
import { FinancesService } from '../../../api/services/finances.service';
import { ReferentielsService } from '../../../api/services/referentiels.service';
import { DroitsService } from '../../../services/droits.service';
import { RapprochementTiersDto } from '../../../api/models/rapprochement-tiers-dto';

const PROCHE: RapprochementTiersDto = {
  id: 'r1', nature: 'CLIENT_TEXTE', motif: 'TIERS_PROCHE', statut: 'A_TRAITER', version: 2, objetId: 'c2',
  objet: { code: 'CLI-0002', libelle: 'Hotel Essai Terenga' },
  candidats: [{ id: 'c1', code: 'CLI-0001', raisonSociale: 'Hôtel Essai Teranga', actif: true },
    { id: 'c2', code: 'CLI-0002', raisonSociale: 'Hotel Essai Terenga', actif: true }],
};
const AMBIGU: RapprochementTiersDto = { id: 'r2', nature: 'CLIENT_TEXTE', motif: 'TIERS_AMBIGU', statut: 'A_TRAITER' };

/** Cas à trancher des tiers (lot 1 / 1f) : jamais de rattachement deviné, décision motivée. */
describe('CasATrancherTiersComponent', () => {
  let fixture: ComponentFixture<CasATrancherTiersComponent>;
  let commercial: jest.Mocked<CommercialService>;
  let finances: jest.Mocked<FinancesService>;
  let droits: jest.Mocked<DroitsService>;

  async function creer(nature: 'client' | 'fournisseur'): Promise<CasATrancherTiersComponent> {
    await TestBed.configureTestingModule({
      imports: [CasATrancherTiersComponent],
      providers: [
        LucideIconsProvider,
        { provide: ActivatedRoute, useValue: { snapshot: { data: { nature } } } },
        { provide: CommercialService, useValue: commercial },
        { provide: FinancesService, useValue: finances },
        { provide: ReferentielsService, useValue: {} },
        { provide: DroitsService, useValue: droits },
        { provide: ToastrService, useValue: { success: jest.fn(), error: jest.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CasATrancherTiersComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    commercial = creerEspion<CommercialService>('CommercialService', ['listerRapprochementClients', 'deciderRapprochementClient']);
    commercial.listerRapprochementClients.mockReturnValue(of([PROCHE]));
    commercial.deciderRapprochementClient.mockReturnValue(of(PROCHE));
    finances = creerEspion<FinancesService>('FinancesService', ['listerRapprochementFournisseurs', 'deciderRapprochementFournisseur']);
    finances.listerRapprochementFournisseurs.mockReturnValue(of([]));
    finances.deciderRapprochementFournisseur.mockReturnValue(of(PROCHE));
    droits = creerEspion<DroitsService>('DroitsService', ['peut']);
    droits.peut.mockReturnValue(true);
  });

  it('actions : un texte ambigu se lie seulement ; un cas proche se lie ou reste distinct', () => {
    expect(actionsTiers(AMBIGU)).toEqual(['LIER']);
    expect(actionsTiers(PROCHE)).toEqual(['LIER', 'DISTINCTS']);
  });

  it('clients : liste à traiter, décision VALIDATION sur commercial.clients', async () => {
    const c = await creer('client');
    expect(commercial.listerRapprochementClients).toHaveBeenCalledWith({ statut: 'A_TRAITER' });
    expect(finances.listerRapprochementFournisseurs).not.toHaveBeenCalled();
    expect(droits.peut).toHaveBeenCalledWith('commercial.clients', 'VALIDATION');
    expect(fixture.nativeElement.querySelectorAll('[data-testid="cas-tiers-ligne"]').length).toBe(1);
    expect(c.titre).toBe('Cas à trancher des clients');
  });

  it('fusion : la fiche en cause n\'est pas proposée comme fiche gardée ; motif et version envoyés', async () => {
    const c = await creer('client');
    c.ouvrir(PROCHE);
    expect(c.candidats(PROCHE)?.map(t => t.id)).toEqual(['c1']);
    c.decision.cibleId = 'c2';
    c.decision.motif = 'Même hôtel, faute de frappe';
    expect(c.decisionValide()).toBe(false);
    c.decision.cibleId = 'c1';
    expect(c.decisionValide()).toBe(true);
    c.decider();
    expect(commercial.deciderRapprochementClient).toHaveBeenCalledWith({
      id: 'r1', body: { action: 'LIER', cibleId: 'c1', motif: 'Même hôtel, faute de frappe', version: 2 },
    });
  });

  it('DISTINCTS : aucune fiche envoyée ; motif trop court refusé', async () => {
    const c = await creer('client');
    c.ouvrir(PROCHE);
    c.decision.action = 'DISTINCTS';
    c.decision.motif = 'court';
    expect(c.decisionValide()).toBe(false);
    c.decision.motif = 'Deux hôtels différents';
    c.decider();
    expect(commercial.deciderRapprochementClient).toHaveBeenCalledWith({
      id: 'r1', body: { action: 'DISTINCTS', cibleId: undefined, motif: 'Deux hôtels différents', version: 2 },
    });
  });

  it('fournisseurs : routes Finances ; 409 TIERS_UTILISE affiché', async () => {
    finances.listerRapprochementFournisseurs.mockReturnValue(of([{ ...PROCHE, nature: 'FOURNISSEUR_TEXTE' }]));
    finances.deciderRapprochementFournisseur.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { error: 'TIERS_UTILISE', message: 'Cette fiche est encore désignée par un contrat client.' },
    })));
    const c = await creer('fournisseur');
    expect(droits.peut).toHaveBeenCalledWith('finances.fournisseurs', 'VALIDATION');
    c.ouvrir(c.cas[0]);
    c.decision = { action: 'LIER', cibleId: 'c1', motif: 'Même fournisseur' };
    c.decider();
    expect(c.erreurDecision).toContain('contrat client');
  });
});
