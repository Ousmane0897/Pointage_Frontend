import { creerEspion } from '../../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../lucide-icons';
import { CasATrancherComponent, actionsPermises, cibleRequise } from './cas-a-trancher.component';
import { RapprochementsService } from '../../../../api/services/rapprochements.service';
import { ReferentielsService } from '../../../../api/services/referentiels.service';
import { DroitsService } from '../../../../services/droits.service';
import { RapprochementFicheDto } from '../../../../api/models/rapprochement-fiche-dto';

const TEL: RapprochementFicheDto = {
  id: 't1', nature: 'DOUBLON_FICHE', motif: 'TELEPHONE_EN_DOUBLE', statut: 'A_TRAITER', version: 0,
  fiches: [
    { id: 'f1', matricule: 'M1', nom: 'Fall', prenom: 'Modou', compteReserve: false },
    { id: 'f2', matricule: 'M2', nom: 'Fall', prenom: 'Awa', compteReserve: true },
  ],
};
const NAISSANCE: RapprochementFicheDto = { ...TEL, id: 'n1', motif: 'DOUBLON_NOM_NAISSANCE' };
const LEGACY: RapprochementFicheDto = {
  id: 'l1', nature: 'FICHE_LEGACY', motif: 'ORPHELIN', statut: 'A_TRAITER', version: 1,
  objet: { nom: 'Ndiaye', prenom: 'Ousmane', agentId: '1001' }, fiches: [],
};
const SITE: RapprochementFicheDto = {
  id: 's1', nature: 'SITE_LIBELLE', motif: 'SITE_AMBIGU', statut: 'A_TRAITER', version: 0,
  objet: { libelle: 'almadies a' }, sites: [{ id: 'S2', code: 'A2', nom: 'Almadies A' }],
};

/** Personnel › Cas à trancher (lot 1 / 1d). */
describe('CasATrancherComponent', () => {
  let fixture: ComponentFixture<CasATrancherComponent>;
  let api: jest.Mocked<RapprochementsService>;
  let referentiels: jest.Mocked<ReferentielsService>;

  beforeEach(async () => {
    api = creerEspion<RapprochementsService>('RapprochementsService', ['listerRapprochementsFiches', 'deciderRapprochementFiche']);
    api.listerRapprochementsFiches.mockReturnValue(of([TEL, NAISSANCE]));
    referentiels = creerEspion<ReferentielsService>('ReferentielsService', ['rechercherSitesReferentiel', 'rechercherEmployesReferentiel']);
    referentiels.rechercherSitesReferentiel.mockReturnValue(of({ content: [{ id: 'S1', code: 'A1', nom: 'Almadies' }] }));
    referentiels.rechercherEmployesReferentiel.mockReturnValue(of({ content: [{ id: 'f9', nom: 'Ndiaye', prenom: 'Ousmane' }] }));
    const droits = creerEspion<DroitsService>('DroitsService', ['peut']);
    droits.peut.mockReturnValue(true);
    await TestBed.configureTestingModule({
      imports: [CasATrancherComponent],
      providers: [
        LucideIconsProvider, provideRouter([]),
        { provide: RapprochementsService, useValue: api },
        { provide: ReferentielsService, useValue: referentiels },
        { provide: DroitsService, useValue: droits },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CasATrancherComponent);
    fixture.detectChanges();
  });

  const el = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  it('actions permises : les règles du serveur', () => {
    expect(actionsPermises(TEL)).toEqual(['LIER', 'IGNORER']);
    expect(actionsPermises(NAISSANCE)).toEqual(['DISTINCTS', 'MEME_PERSONNE']);
    expect(actionsPermises(LEGACY)).toEqual(['LIER', 'CREER', 'IGNORER']);
    expect(actionsPermises(SITE)).toEqual(['LIER', 'IGNORER']);
    expect(cibleRequise(NAISSANCE, 'MEME_PERSONNE')).toBe(true);
    expect(cibleRequise(NAISSANCE, 'DISTINCTS')).toBe(false);
    expect(cibleRequise(LEGACY, 'CREER')).toBe(false);
  });

  it('liste les doublons et signale une fiche réservée à la Direction', () => {
    expect(api.listerRapprochementsFiches).toHaveBeenCalledWith({ statut: 'A_TRAITER', nature: 'DOUBLON_FICHE' });
    expect(fixture.nativeElement.textContent).toContain('décision réservée à la Direction');
    expect(el('cas-motif')?.textContent).toContain('Même téléphone sur plusieurs fiches');
  });

  it('téléphone en double : rend le numéro à une fiche du groupe, refus du serveur affiché', () => {
    const c = fixture.componentInstance;
    c.ouvrir(TEL);
    expect(c.decision.action).toBe('LIER');
    c.decision.motif = 'Numéro confirmé par la personne';
    expect(c.decisionValide()).toBe(false);
    c.decision.cibleId = 'f2';
    api.deciderRapprochementFiche.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 403, error: { error: 'RESERVE_DIRECTION', message: 'Fiche reliée à un compte DIRECTION ou ADMIN.' },
    })));
    c.decider();
    fixture.detectChanges();
    expect(api.deciderRapprochementFiche).toHaveBeenCalledWith({
      id: 't1', body: { action: 'LIER', cibleId: 'f2', motif: 'Numéro confirmé par la personne', version: 0 },
    });
    expect(el('cas-erreur-decision')?.textContent).toContain('Fiche reliée à un compte DIRECTION ou ADMIN.');
  });

  it('libellé de site : charge les sites actifs ; ignorer n’envoie pas de cible', () => {
    const c = fixture.componentInstance;
    c.ouvrir(SITE);
    expect(referentiels.rechercherSitesReferentiel).toHaveBeenCalledWith({ actif: true, size: 200 });
    expect(c.sites.map(s => s.id)).toEqual(['S1']);
    c.decision = { action: 'IGNORER', cibleId: 'S1', motif: 'Site fermé depuis 2024' };
    api.deciderRapprochementFiche.mockReturnValue(of({ ...SITE, statut: 'TRAITE' }));
    c.decider();
    expect(api.deciderRapprochementFiche.mock.calls[0][0].body.cibleId).toBeUndefined();
    expect(c.courant).toBeNull();
  });

  it('ancienne fiche : recherche d’une autre fiche dans le référentiel', () => {
    const c = fixture.componentInstance;
    c.ouvrir(LEGACY);
    c.recherche = 'nd';
    c.rechercherFiche();
    expect(referentiels.rechercherEmployesReferentiel).toHaveBeenCalledWith({ q: 'nd', page: 0, size: 20 });
    expect(c.resultats[0].id).toBe('f9');
  });
});
