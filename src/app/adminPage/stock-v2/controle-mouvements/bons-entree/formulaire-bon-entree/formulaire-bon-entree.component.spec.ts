import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { FormulaireBonEntreeComponent } from './formulaire-bon-entree.component';
import { StockV2BonEntreeService } from '../../../../../services/stock-v2-bon-entree.service';
import { creerLigneBon } from '../../shared/editeur-lignes-bon/editeur-lignes-bon.component';

/** Bon d'entrée (lot 1 / 1f) : un achat désigne la fiche de son fournisseur, jamais un texte. */
describe('FormulaireBonEntreeComponent — fournisseur par sa fiche', () => {
  let service: jest.Mocked<StockV2BonEntreeService>;

  function creer(): FormulaireBonEntreeComponent {
    service = creerEspion<StockV2BonEntreeService>('StockV2BonEntreeService', ['creer', 'modifier', 'getById']);
    service.creer.mockReturnValue(of({ id: 'b1' }) as never);
    TestBed.configureTestingModule({
      imports: [FormulaireBonEntreeComponent],
      providers: [
        { provide: StockV2BonEntreeService, useValue: service },
        { provide: Router, useValue: creerEspion('Router', ['navigate']) },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error', 'warning']) },
      ],
    });
    TestBed.overrideComponent(FormulaireBonEntreeComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(FormulaireBonEntreeComponent).componentInstance;
    c.ngOnInit();
    c.form.patchValue({ siteDestinationId: 's1' });
    c.lignes.clear();
    c.lignes.push(creerLigneBon({ produitId: 'p1', quantite: 5 }));
    return c;
  }

  it("un achat sans fiche fournisseur n'est pas envoyé", () => {
    const c = creer();
    expect(c.fournisseurRequis).toBe(true);
    c.enregistrer();
    expect(service.creer).not.toHaveBeenCalled();
  });

  it("envoie l'id du fournisseur, jamais un nom", () => {
    const c = creer();
    c.form.patchValue({ fournisseurId: 'e2e-fournisseur-chimie' });
    c.enregistrer();
    const payload = service.creer.mock.calls[0][0];
    expect(payload.fournisseurId).toBe('e2e-fournisseur-chimie');
    expect(payload).not.toHaveProperty('fournisseur');
  });

  it('une réintégration se passe de fournisseur', () => {
    const c = creer();
    c.form.patchValue({ type: 'REINTEGRATION' });
    expect(c.fournisseurRequis).toBe(false);
    c.enregistrer();
    expect(service.creer.mock.calls[0][0].fournisseurId).toBeUndefined();
  });
});
