import { creerEspion } from '../../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { FormulaireBonSortieComponent } from './formulaire-bon-sortie.component';
import { StockV2BonSortieService } from '../../../../../services/stock-v2-bon-sortie.service';
import { StockV2BonPermissionsService } from '../../../../../services/stock-v2-bon-permissions.service';
import { creerLigneBon } from '../../shared/editeur-lignes-bon/editeur-lignes-bon.component';

/** Bon de sortie vers un client (lot 1 / 1f) : la fiche client par son id, le nom recopié par le serveur. */
describe('FormulaireBonSortieComponent — client par sa fiche', () => {
  let service: jest.Mocked<StockV2BonSortieService>;

  function creer(): FormulaireBonSortieComponent {
    service = creerEspion<StockV2BonSortieService>('StockV2BonSortieService', ['creer', 'modifier', 'getById']);
    service.creer.mockReturnValue(of({ id: 'b1' }) as never);
    TestBed.configureTestingModule({
      imports: [FormulaireBonSortieComponent],
      providers: [
        { provide: StockV2BonSortieService, useValue: service },
        { provide: StockV2BonPermissionsService, useValue: creerEspion('StockV2BonPermissionsService', ['peutModifier']) },
        { provide: Router, useValue: creerEspion('Router', ['navigate']) },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error', 'warning']) },
      ],
    });
    TestBed.overrideComponent(FormulaireBonSortieComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(FormulaireBonSortieComponent).componentInstance;
    c.ngOnInit();
    c.form.patchValue({ siteSourceId: 's1', destType: 'CLIENT' });
    c.lignes.clear();
    c.lignes.push(creerLigneBon({ produitId: 'p1', quantite: 2 }));
    return c;
  }

  it('un destinataire CLIENT exige la fiche client', () => {
    const c = creer();
    c.enregistrer();
    expect(service.creer).not.toHaveBeenCalled();
  });

  it("envoie l'id du client, jamais son nom", () => {
    const c = creer();
    c.form.patchValue({ destClientId: 'e2e-client-alpha' });
    c.enregistrer();
    const destinataire = service.creer.mock.calls[0][0].destinataire;
    expect(destinataire).toEqual({ type: 'CLIENT', clientId: 'e2e-client-alpha' });
  });
});
