import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';

import { DroitsService } from '../../../../../services/droits.service';
import { FormulaireEmployeComponent } from './formulaire-employe.component';
import { DossierEmployeService } from '../../../../../services/dossier-employe.service';
import { TerrainSiteClientService } from '../../../../../services/terrain-site-client.service';
import { DocumentEmployeService } from '../../../../../services/document-employe.service';
import { ContratService } from '../../../../../services/contrat.service';
import { ReferentielsService } from '../../../../../api/services/referentiels.service';

/**
 * Règle du 16/12 : l'e-mail d'une fiche du Personnel est facultatif (comme côté serveur) ;
 * son format est contrôlé quand il est rempli. Seule la création d'un compte INTERNE l'exige.
 */
describe('FormulaireEmployeComponent — e-mail facultatif', () => {
  const ficheSansEmail = {
    id: 'e1',
    agentId: '9102',
    matricule: 'A02',
    numeroIdentification: '2751199000202',
    nom: 'Fall',
    prenom: 'Aminata',
    dateNaissance: '1993-06-02',
    genre: 'FEMME',
    nationalite: 'Sénégalaise',
    situationMatrimoniale: 'MARIE',
    poste: 'Agent de propreté',
    departement: 'Exploitation',
    dateEmbauche: '2021-09-01',
    statut: 'ACTIF',
    superieurHierarchiqueId: 'sup-1',
    telephone: '+221770000002',
    adresse: 'Guédiawaye, Dakar',
    affectations: [{ siteId: 's2', site: 'Entrepôt', dateEntree: '2021-09-01', joursTravail: 'LUN_VEN' }],
  };

  let dossierService: {
    getValeursFiltres: jest.Mock;
    getEmployeById: jest.Mock;
    modifierEmploye: jest.Mock;
    creerEmploye: jest.Mock;
  };

  function creer(id: string | null, salaires = false, fiche: Record<string, unknown> = {}): FormulaireEmployeComponent {
    dossierService = {
      getValeursFiltres: jest.fn(() => of({ departements: [], sites: [], postes: [] })),
      getEmployeById: jest.fn(() => of({ ...ficheSansEmail, ...fiche })),
      modifierEmploye: jest.fn(() => of({ ...ficheSansEmail })),
      creerEmploye: jest.fn(() => of({ ...ficheSansEmail })),
    };
    TestBed.configureTestingModule({
      imports: [FormulaireEmployeComponent],
      providers: [
        { provide: DossierEmployeService, useValue: dossierService },
        { provide: TerrainSiteClientService, useValue: {} },
        { provide: DocumentEmployeService, useValue: {} },
        { provide: ContratService, useValue: {} },
        { provide: DroitsService, useValue: { sensible: jest.fn(() => salaires), peut: jest.fn(() => true) } },
        { provide: ReferentielsService, useValue: { rechercherSitesReferentiel: jest.fn(() => of({ content: [] })) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
        { provide: Router, useValue: { navigate: jest.fn() } },
        { provide: ToastrService, useValue: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() } },
      ],
    });
    // Logique du formulaire seule : le gabarit (sélecteurs, icônes) n'est pas en cause ici.
    TestBed.overrideComponent(FormulaireEmployeComponent, { set: { template: '', imports: [] } });
    const composant = TestBed.createComponent(FormulaireEmployeComponent).componentInstance;
    composant.ngOnInit();
    return composant;
  }

  function lireBlob(blob: Blob): Promise<string> {
    return new Promise(resolve => {
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(String(lecteur.result));
      lecteur.readAsText(blob);
    });
  }

  function controlesInvalides(c: FormulaireEmployeComponent): string[] {
    const invalides: string[] = [];
    const parcourir = (ctrl: import('@angular/forms').AbstractControl, chemin: string) => {
      const enfants = (ctrl as unknown as { controls?: Record<string, import('@angular/forms').AbstractControl> }).controls;
      if (enfants) Object.entries(enfants).forEach(([k, v]) => parcourir(v, chemin ? `${chemin}.${k}` : k));
      else if (ctrl.invalid) invalides.push(chemin);
    };
    parcourir(c.employeForm, '');
    return invalides;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('une fiche sans e-mail est enregistrable ; aucune adresse inventée n\'est envoyée', async () => {
    const c = creer('e1');
    expect(c.contactsGroup.get('email')?.value).toBe('');
    expect(controlesInvalides(c)).toEqual([]);
    expect(c.contactsGroup.valid).toBe(true);

    c.sauvegarder();

    expect(dossierService.modifierEmploye).toHaveBeenCalledTimes(1);
    const [id, formData] = dossierService.modifierEmploye.mock.calls[0] as [string, FormData];
    expect(id).toBe('e1');
    const envoye = JSON.parse(await lireBlob(formData.get('dossier') as Blob)) as Record<string, unknown>;
    expect(envoye['email']).toBe('');
    expect(envoye['telephone']).toBe('+221770000002');
  });

  it('un e-mail rempli est contrôlé : format invalide refusé, adresse valide acceptée (espaces retirés)', async () => {
    const c = creer('e1');
    const email = c.contactsGroup.get('email')!;
    email.setValue('pas-un-email');
    expect(email.hasError('email')).toBe(true);
    expect(email.hasError('required')).toBe(false);

    email.setValue('aminata.fall@exemple.sn');
    expect(email.valid).toBe(true);
    c.sauvegarder();
    const formData = dossierService.modifierEmploye.mock.calls[0][1] as FormData;
    const envoye = JSON.parse(await lireBlob(formData.get('dossier') as Blob)) as Record<string, unknown>;
    expect(envoye['email']).toBe('aminata.fall@exemple.sn');
  });

  it('à la création, l\'e-mail vide n\'est pas un champ obligatoire de l\'étape Contacts', () => {
    const c = creer(null);
    c.contactsGroup.patchValue({ telephone: '+221770000009', adresse: 'Pikine', email: '' });
    expect(c.contactsGroup.get('email')?.valid).toBe(true);
    expect(c.contactsGroup.valid).toBe(true);
  });

  it('paie (1f) : sans le droit SALAIRES, ni n° IPRES/CSS ni mode de paiement ne sont envoyés', async () => {
    const c = creer('e1', false, { numeroIpres: null, numeroCss: null, modePaiement: null, _masques: ['numeroIpres', 'numeroCss', 'modePaiement'] });
    expect(c.voitSalaires).toBe(false);
    c.sauvegarder();
    const formData = dossierService.modifierEmploye.mock.calls[0][1] as FormData;
    const envoye = JSON.parse(await lireBlob(formData.get('dossier') as Blob)) as Record<string, unknown>;
    expect('numeroIpres' in envoye).toBe(false);
    expect('numeroCss' in envoye).toBe(false);
    expect('modePaiement' in envoye).toBe(false);
  });

  it('paie (1f) : avec SALAIRES, la fiche est relue et le mode de paiement envoyé ; espèces sans compte', async () => {
    const c = creer('e1', true, { numeroIpres: 'IP-1', numeroCss: 'CSS-1',
      modePaiement: { type: 'VIREMENT', compte: 'SN012 0001', banque: 'Banque essai' } });
    expect(c.paieForm.getRawValue()).toEqual({ numeroIpres: 'IP-1', numeroCss: 'CSS-1', type: 'VIREMENT', compte: 'SN012 0001', banque: 'Banque essai' });
    c.paieForm.patchValue({ type: 'ESPECES', numeroCss: '' });
    c.sauvegarder();
    const formData = dossierService.modifierEmploye.mock.calls[0][1] as FormData;
    const envoye = JSON.parse(await lireBlob(formData.get('dossier') as Blob)) as Record<string, unknown>;
    expect(envoye['numeroIpres']).toBe('IP-1');
    expect(envoye['numeroCss']).toBe('');
    expect(envoye['modePaiement']).toEqual({ type: 'ESPECES' });
  });
});
