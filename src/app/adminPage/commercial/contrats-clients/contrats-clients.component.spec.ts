import { creerEspion } from '../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../lucide-icons';
import { ContratsClientsComponent } from './contrats-clients.component';
import { CommercialService } from '../../../api/services/commercial.service';
import { ReferentielsService } from '../../../api/services/referentiels.service';
import { DroitsService } from '../../../services/droits.service';
import { ContratClientDto } from '../../../api/models/contrat-client-dto';

const BROUILLON: ContratClientDto = {
  id: 'k1', version: 3, libelleNumero: 'BROUILLON-abc123', statut: 'BROUILLON', clientId: 'c1',
  clientCode: 'CLI-0001', clientRaisonSociale: 'Client essai Alpha', montantMensuelHt: 450000,
  sites: [{ siteId: 's1', siteNom: 'Siège essai', effectifPrevu: 3 }],
};
const EN_COURS: ContratClientDto = { ...BROUILLON, id: 'k2', statut: 'EN_COURS', libelleNumero: 'CTR-2026-0001', numero: 'CTR-2026-0001' };

/** Commercial › Contrats clients (lot 1 / 1f) : pièce CTR, montant sous CA_SITES. */
describe('ContratsClientsComponent', () => {
  let fixture: ComponentFixture<ContratsClientsComponent>;
  let commercial: jest.Mocked<CommercialService>;
  let droits: jest.Mocked<DroitsService>;
  let dialog: { open: jest.Mock };

  async function creer(caSites: boolean): Promise<void> {
    droits.sensible.mockReturnValue(caSites);
    await TestBed.configureTestingModule({
      imports: [ContratsClientsComponent],
      providers: [
        LucideIconsProvider,
        { provide: CommercialService, useValue: commercial },
        { provide: ReferentielsService, useValue: referentiels },
        { provide: DroitsService, useValue: droits },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ContratsClientsComponent);
    fixture.detectChanges();
  }

  let referentiels: jest.Mocked<ReferentielsService>;

  beforeEach(() => {
    commercial = creerEspion<CommercialService>('CommercialService', ['listerContratsClients', 'lireContratClient',
      'creerContratClient', 'modifierContratClient', 'validerContratClient', 'terminerContratClient',
      'annulerContratClient', 'abandonnerContratClient']);
    commercial.listerContratsClients.mockReturnValue(of({ content: [BROUILLON, EN_COURS], totalElements: 2 }));
    commercial.lireContratClient.mockImplementation(p => of(p.id === 'k1' ? BROUILLON : EN_COURS));
    commercial.creerContratClient.mockReturnValue(of(BROUILLON));
    commercial.modifierContratClient.mockReturnValue(of(BROUILLON));
    commercial.validerContratClient.mockReturnValue(of(EN_COURS));
    commercial.terminerContratClient.mockReturnValue(of({ ...EN_COURS, statut: 'TERMINE' }));
    commercial.annulerContratClient.mockReturnValue(of({ ...EN_COURS, statut: 'ANNULE' }));
    referentiels = creerEspion<ReferentielsService>('ReferentielsService', ['rechercherSitesReferentiel']);
    referentiels.rechercherSitesReferentiel.mockReturnValue(of({ content: [
      { id: 's1', code: 'E2E-S1', nom: 'Siège essai', clientId: 'c1' },
      { id: 's2', code: 'S2', nom: 'Site sans client' },
      { id: 's3', code: 'S3', nom: 'Site d’un autre client', clientId: 'c9' },
    ] }));
    droits = creerEspion<DroitsService>('DroitsService', ['peut', 'sensible']);
    droits.peut.mockReturnValue(true);
    dialog = { open: jest.fn().mockReturnValue({ afterClosed: () => of({ motif: 'Fin de la prestation au siège' }) }) };
  });

  it('liste les contrats et ouvre un brouillon en modification', async () => {
    await creer(true);
    const c = fixture.componentInstance;
    expect(fixture.nativeElement.querySelectorAll('[data-testid="contrat-ligne"]').length).toBe(2);
    c.ouvrir(BROUILLON);
    expect(c.saisie?.id).toBe('k1');
    expect(c.saisie?.sites).toEqual([{ siteId: 's1', effectifPrevu: 3 }]);
  });

  it('ne propose que les sites du client choisi et ceux sans client', async () => {
    await creer(true);
    const c = fixture.componentInstance;
    c.nouveau();
    expect(c.sitesProposes()).toEqual([]);
    c.saisie!.clientId = 'c1';
    expect(c.sitesProposes().map(s => s.id)).toEqual(['s1', 's2']);
  });

  it('sans CA_SITES, le montant n’est ni affiché ni envoyé', async () => {
    await creer(false);
    const c = fixture.componentInstance;
    c.nouveau();
    c.saisie!.clientId = 'c1';
    c.saisie!.montantMensuelHt = 999;
    c.enregistrer();
    expect(commercial.creerContratClient.mock.calls[0][0].body).not.toHaveProperty('montantMensuelHt');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="contrat-saisie-montant"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="contrat-montant-masque"]')).not.toBeNull();
  });

  it('avec CA_SITES, le montant est envoyé ; client et sites par leur id', async () => {
    await creer(true);
    const c = fixture.componentInstance;
    c.nouveau();
    c.saisie!.clientId = 'c1';
    c.saisie!.montantMensuelHt = 450000;
    c.ajouterSite();
    c.saisie!.sites[0].siteId = 's1';
    c.ajouterSite();
    c.enregistrer();
    expect(commercial.creerContratClient).toHaveBeenCalledWith({ body: expect.objectContaining({
      clientId: 'c1', montantMensuelHt: 450000, sites: [{ siteId: 's1', effectifPrevu: undefined }],
    }) });
  });

  it('valider enregistre le brouillon affiché puis le valide', async () => {
    await creer(true);
    const c = fixture.componentInstance;
    c.ouvrir(BROUILLON);
    c.valider();
    expect(commercial.modifierContratClient).toHaveBeenCalledWith({ id: 'k1', body: expect.objectContaining({ version: 3 }) });
    expect(commercial.validerContratClient).toHaveBeenCalledWith({ id: 'k1' });
    expect(c.courant?.statut).toBe('EN_COURS');
    expect(c.saisie).toBeNull();
  });

  it('terminer et annuler demandent un motif', async () => {
    await creer(true);
    const c = fixture.componentInstance;
    c.ouvrir(EN_COURS);
    c.terminer();
    expect(commercial.terminerContratClient).toHaveBeenCalledWith({ id: 'k2', body: { motif: 'Fin de la prestation au siège' } });
    c.ouvrir(EN_COURS);
    c.annuler();
    expect(commercial.annulerContratClient).toHaveBeenCalledWith({ id: 'k2', body: { motif: 'Fin de la prestation au siège' } });
  });

  it('un montant masqué par le serveur s’affiche « masqué »', async () => {
    commercial.listerContratsClients.mockReturnValue(of({ content: [{ ...EN_COURS, montantMensuelHt: undefined, _masques: ['montantMensuelHt'] } as ContratClientDto], totalElements: 1 }));
    await creer(false);
    expect(fixture.nativeElement.textContent).toContain('masqué');
  });
});
