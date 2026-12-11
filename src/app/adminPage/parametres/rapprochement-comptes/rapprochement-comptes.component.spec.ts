import { creerEspion } from '../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../lucide-icons';
import { RapprochementComptesComponent } from './rapprochement-comptes.component';
import { RapprochementsService } from '../../../api/services/rapprochements.service';
import { ComptesService } from '../../../api/services/comptes.service';
import { DroitsService } from '../../../services/droits.service';
import { RapprochementCompteDto } from '../../../api/models/rapprochement-compte-dto';

const CAS: RapprochementCompteDto = {
  id: 'r1', compteId: 'c1', email: 'a@exemple.test', prenom: 'Awa', nom: 'Diop', compteActif: true,
  motif: 'FICHES_MULTIPLES', statut: 'A_TRAITER', version: 3,
  candidats: [
    { id: 'f1', matricule: 'M1', nom: 'Diop', prenom: 'Awa', dejaLiee: true },
    { id: 'f2', matricule: 'M2', nom: 'Diop', prenom: 'Awa', dejaLiee: false },
  ],
};

/** Paramètres et accès › Rapprochement des comptes (lot 1 / 1d). */
describe('RapprochementComptesComponent', () => {
  let fixture: ComponentFixture<RapprochementComptesComponent>;
  let api: jest.Mocked<RapprochementsService>;
  let droits: jest.Mocked<DroitsService>;

  async function creer(validation: boolean) {
    api = creerEspion<RapprochementsService>('RapprochementsService', ['listerRapprochementsComptes', 'deciderRapprochementCompte']);
    api.listerRapprochementsComptes.mockReturnValue(of([CAS]));
    const comptes = creerEspion<ComptesService>('ComptesService', ['fichesSansCompte']);
    comptes.fichesSansCompte.mockReturnValue(of([{ id: 'f3', libelle: 'M3 — Sy Binta' }, { id: 'f2', libelle: 'M2' }]));
    droits = creerEspion<DroitsService>('DroitsService', ['peut']);
    droits.peut.mockImplementation((cle: string, niveau?: string) => cle === 'parametres.utilisateurs' && (niveau !== 'VALIDATION' || validation));
    await TestBed.configureTestingModule({
      imports: [RapprochementComptesComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: RapprochementsService, useValue: api },
        { provide: ComptesService, useValue: comptes },
        { provide: DroitsService, useValue: droits },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RapprochementComptesComponent);
    fixture.detectChanges();
  }

  const el = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  it('liste les comptes à traiter avec leur motif', async () => {
    await creer(true);
    expect(api.listerRapprochementsComptes).toHaveBeenCalledWith({ statut: 'A_TRAITER' });
    expect(el('rapprochement-motif')?.textContent).toContain('Plusieurs fiches correspondent');
  });

  it('sans VALIDATION, aucun bouton de décision', async () => {
    await creer(false);
    expect(el('rapprochement-decider')).toBeNull();
  });

  it('propose la première fiche libre, exclut les candidates des autres fiches, envoie la version', async () => {
    await creer(true);
    const c = fixture.componentInstance;
    c.ouvrir(CAS);
    expect(c.decision.employeId).toBe('f2');
    expect(c.autresFiches().map(f => f.id)).toEqual(['f3']);
    expect(c.decisionValide()).toBe(false);
    c.decision.motif = 'Même personne vérifiée';
    api.deciderRapprochementCompte.mockReturnValue(of({ ...CAS, statut: 'TRAITE' }));
    c.decider();
    expect(api.deciderRapprochementCompte).toHaveBeenCalledWith({
      id: 'r1',
      body: { action: 'LIER', employeId: 'f2', dateExpiration: undefined, motif: 'Même personne vérifiée', version: 3 },
    });
    expect(c.courant).toBeNull();
  });

  it('accès externe : date de fin exigée ; refus du serveur affiché tel quel', async () => {
    await creer(true);
    const c = fixture.componentInstance;
    c.ouvrir(CAS);
    c.decision = { action: 'EXTERNE', employeId: 'f2', dateExpiration: '', motif: 'Prestataire du ménage' };
    expect(c.decisionValide()).toBe(false);
    c.decision.dateExpiration = '2027-06-30';
    api.deciderRapprochementCompte.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 403, error: { error: 'RESERVE_DIRECTION', message: 'Réservé à un compte DIRECTION.' },
    })));
    c.decider();
    fixture.detectChanges();
    expect(el('rapprochement-erreur-decision')?.textContent).toContain('Réservé à un compte DIRECTION.');
    expect(api.deciderRapprochementCompte.mock.calls[0][0].body.employeId).toBeUndefined();
  });
});
