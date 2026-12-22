import { creerEspion } from '../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../lucide-icons';
import { ListeTiersComponent } from './liste-tiers.component';
import { CommercialService } from '../../../api/services/commercial.service';
import { FinancesService } from '../../../api/services/finances.service';
import { ParametresService } from '../../../services/parametres.service';
import { DroitsService } from '../../../services/droits.service';
import { ClientDto } from '../../../api/models/client-dto';
import { ListeChoix } from '../../../models/parametres.model';

const ALPHA: ClientDto = { id: 'c1', code: 'CLI-0001', raisonSociale: 'Client essai Alpha', statut: 'CLIENT', actif: true, version: 2 };
const ANCIEN: ClientDto = { id: 'c2', code: 'CLI-0002', raisonSociale: 'Ancien client', statut: 'ANCIEN', actif: false };

/** Commercial › Clients et Finances › Fournisseurs (lot 1 / 1f) : fiches uniques, code serveur, pas de suppression. */
describe('ListeTiersComponent', () => {
  let fixture: ComponentFixture<ListeTiersComponent>;
  let commercial: jest.Mocked<CommercialService>;
  let finances: jest.Mocked<FinancesService>;
  let droits: jest.Mocked<DroitsService>;
  let toastr: jest.Mocked<ToastrService>;
  let dialog: { open: jest.Mock };

  async function creer(nature: 'client' | 'fournisseur', niveau: 'SAISIE' | 'TOUT' = 'TOUT'): Promise<void> {
    droits.peut.mockImplementation((_cle: string, n?: string) => n !== 'TOUT' || niveau === 'TOUT');
    await TestBed.configureTestingModule({
      imports: [ListeTiersComponent],
      providers: [
        LucideIconsProvider,
        { provide: ActivatedRoute, useValue: { snapshot: { data: { nature } } } },
        { provide: CommercialService, useValue: commercial },
        { provide: FinancesService, useValue: finances },
        { provide: ParametresService, useValue: parametres },
        { provide: DroitsService, useValue: droits },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastrService, useValue: toastr },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ListeTiersComponent);
    fixture.detectChanges();
  }

  let parametres: jest.Mocked<ParametresService>;

  beforeEach(() => {
    commercial = creerEspion<CommercialService>('CommercialService',
      ['listerClients', 'creerClient', 'modifierClient', 'desactiverClient', 'reactiverClient']);
    commercial.listerClients.mockReturnValue(of({ content: [ALPHA, ANCIEN], totalElements: 2 }));
    commercial.creerClient.mockReturnValue(of({ ...ALPHA, code: 'CLI-0003' }));
    commercial.modifierClient.mockReturnValue(of(ALPHA));
    commercial.desactiverClient.mockReturnValue(of(ALPHA));
    commercial.reactiverClient.mockReturnValue(of(ANCIEN));
    finances = creerEspion<FinancesService>('FinancesService',
      ['listerFournisseurs', 'creerFournisseur', 'modifierFournisseur', 'desactiverFournisseur', 'reactiverFournisseur']);
    finances.listerFournisseurs.mockReturnValue(of({ content: [], totalElements: 0 }));
    finances.creerFournisseur.mockReturnValue(of({ id: 'f1', code: 'FRS-0001' }));
    parametres = creerEspion<ParametresService>('ParametresService', ['liste']);
    parametres.liste.mockReturnValue(of({
      elements: [{ code: 'COMPTANT', libelle: 'Comptant', ordre: 1, statut: 'EN_VIGUEUR' }],
    } as unknown as ListeChoix));
    droits = creerEspion<DroitsService>('DroitsService', ['peut']);
    toastr = creerEspion<ToastrService>('ToastrService', ['success', 'error']);
    dialog = { open: jest.fn().mockReturnValue({ afterClosed: () => of({ motif: 'Client parti à la concurrence' }) }) };
  });

  it('liste les clients actifs ; Désactiver ou Réactiver selon l’état, jamais Supprimer', async () => {
    await creer('client');
    expect(commercial.listerClients).toHaveBeenCalledWith(expect.objectContaining({ actif: true, page: 0, size: 50 }));
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('[data-testid="tiers-ligne"]').length).toBe(2);
    expect(el.querySelectorAll('[data-testid="tiers-desactiver"]').length).toBe(1);
    expect(el.querySelectorAll('[data-testid="tiers-reactiver"]').length).toBe(1);
    expect(el.textContent).not.toContain('Supprimer');
  });

  it('sans TOUT, ni désactivation ni réactivation', async () => {
    await creer('client', 'SAISIE');
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('[data-testid="tiers-modifier"]').length).toBe(1);
    expect(el.querySelectorAll('[data-testid="tiers-desactiver"]').length).toBe(0);
    expect(el.querySelectorAll('[data-testid="tiers-reactiver"]').length).toBe(0);
  });

  it('crée un client sans code ni état : le serveur attribue le code', async () => {
    await creer('client');
    const c = fixture.componentInstance;
    c.nouveau();
    expect(c.saisieValide()).toBe(false);
    c.saisie!.raisonSociale = '  Client essai Gamma ';
    c.saisie!.ninea = '';
    c.saisie!.contacts.push({ nom: 'Awa', telephone: '' });
    c.enregistrer();
    const body = commercial.creerClient.mock.calls[0][0].body;
    expect(body).toEqual(expect.objectContaining({ raisonSociale: 'Client essai Gamma', statut: 'PROSPECT', ninea: undefined }));
    expect(body).not.toHaveProperty('code');
    expect(body).not.toHaveProperty('actif');
    expect(body.contacts).toEqual([{ nom: 'Awa', fonction: undefined, telephone: undefined, email: undefined }]);
    expect(toastr.success).toHaveBeenCalledWith('Fiche CLI-0003 créée.');
  });

  it('un contact sans nom bloque l’enregistrement', async () => {
    await creer('client');
    const c = fixture.componentInstance;
    c.nouveau();
    c.saisie!.raisonSociale = 'X';
    c.ajouterContact();
    expect(c.saisieValide()).toBe(false);
  });

  it('modifie avec la version lue ; un doublon affiche le message du serveur', async () => {
    commercial.modifierClient.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { error: 'DOUBLON', message: 'Un client porte déjà cette raison sociale : CLI-0009' },
    })));
    await creer('client');
    const c = fixture.componentInstance;
    c.modifier(ALPHA);
    c.enregistrer();
    expect(commercial.modifierClient).toHaveBeenCalledWith({ id: 'c1', body: expect.objectContaining({ version: 2 }) });
    expect(c.erreurSaisie).toBe('Un client porte déjà cette raison sociale : CLI-0009');
  });

  it('désactive avec le motif saisi', async () => {
    await creer('client');
    fixture.componentInstance.desactiver(ALPHA);
    expect(commercial.desactiverClient).toHaveBeenCalledWith({ id: 'c1', body: { motif: 'Client parti à la concurrence' } });
  });

  it('fournisseur : condition de paiement de la liste entreprise.conditionsPaiement, sans statut', async () => {
    await creer('fournisseur');
    const c = fixture.componentInstance;
    expect(parametres.liste).toHaveBeenCalledWith('entreprise.conditionsPaiement');
    expect(c.conditions).toEqual([{ code: 'COMPTANT', libelle: 'Comptant' }]);
    c.nouveau();
    c.saisie!.raisonSociale = 'Chimie essai';
    c.saisie!.conditionPaiement = 'COMPTANT';
    c.enregistrer();
    const body = finances.creerFournisseur.mock.calls[0][0].body;
    expect(body).toEqual(expect.objectContaining({ raisonSociale: 'Chimie essai', conditionPaiement: 'COMPTANT' }));
    expect(body).not.toHaveProperty('statut');
    expect(commercial.listerClients).not.toHaveBeenCalled();
  });
});
