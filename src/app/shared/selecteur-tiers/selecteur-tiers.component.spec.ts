import { creerEspion } from '../../../testing/espions';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { of } from 'rxjs';

import { SelecteurTiersComponent, TiersReference } from './selecteur-tiers.component';
import { ReferentielsService } from '../../api/services/referentiels.service';
import { LucideIconsProvider } from '../../lucide-icons';

/** Sélecteur de client ou de fournisseur (lot 1 / 1f) : un tiers se désigne par son id. */
describe('SelecteurTiersComponent', () => {
  let component: SelecteurTiersComponent;
  let referentiels: jest.Mocked<ReferentielsService>;
  const client: TiersReference = { id: 'c1', code: 'CLI-0001', raisonSociale: 'Client essai Alpha', ville: 'Dakar' };
  const fournisseur: TiersReference = { id: 'f1', code: 'FRS-0001', raisonSociale: 'Chimie essai' };

  function creer(nature: 'client' | 'fournisseur'): void {
    const fixture = TestBed.createComponent(SelecteurTiersComponent);
    component = fixture.componentInstance;
    component.nature = nature;
    fixture.detectChanges();
  }

  beforeEach(() => {
    referentiels = creerEspion('ReferentielsService', ['rechercherClientsReferentiel', 'lireClientReferentiel',
      'rechercherFournisseursReferentiel', 'lireFournisseurReferentiel']);
    referentiels.rechercherClientsReferentiel.mockReturnValue(of({ content: [client], totalElements: 1 }));
    referentiels.lireClientReferentiel.mockReturnValue(of(client));
    referentiels.rechercherFournisseursReferentiel.mockReturnValue(of({ content: [fournisseur], totalElements: 1 }));
    referentiels.lireFournisseurReferentiel.mockReturnValue(of(fournisseur));
    TestBed.configureTestingModule({
      imports: [SelecteurTiersComponent],
      providers: [LucideIconsProvider, { provide: ReferentielsService, useValue: referentiels }],
    });
  });

  it('cherche les seuls clients actifs par le référentiel', fakeAsync(() => {
    creer('client');
    component.recherche.setValue('alp');
    tick(300);
    expect(referentiels.rechercherClientsReferentiel).toHaveBeenCalledWith(expect.objectContaining({ q: 'alp', actif: true }));
    expect(referentiels.rechercherFournisseursReferentiel).not.toHaveBeenCalled();
    expect(component.resultats).toEqual([client]);
    expect(component.prefixe).toBe('selecteur-client');
  }));

  it('cherche les fournisseurs quand la nature est fournisseur', fakeAsync(() => {
    creer('fournisseur');
    component.onFocus();
    expect(referentiels.rechercherFournisseursReferentiel).toHaveBeenCalledWith(expect.objectContaining({ actif: true }));
    expect(component.prefixe).toBe('selecteur-fournisseur');
  }));

  it("expose l'id et émet la fiche choisie, jamais un texte", () => {
    creer('client');
    const valeurs: (string | null)[] = [];
    const emis: (TiersReference | null)[] = [];
    component.registerOnChange(v => valeurs.push(v));
    component.tiersSelectionne.subscribe(t => emis.push(t));
    component.selectionner(client);
    expect(valeurs).toEqual(['c1']);
    expect(emis).toEqual([client]);
    expect(component.recherche.value).toBe('CLI-0001 — Client essai Alpha');
    component.effacer();
    expect(valeurs).toEqual(['c1', null]);
  });

  it("relit la fiche d'un id existant (modification)", () => {
    creer('fournisseur');
    component.writeValue('f1');
    expect(referentiels.lireFournisseurReferentiel).toHaveBeenCalledWith({ id: 'f1' });
    expect(component.tiersCourant).toEqual(fournisseur);
  });
});
