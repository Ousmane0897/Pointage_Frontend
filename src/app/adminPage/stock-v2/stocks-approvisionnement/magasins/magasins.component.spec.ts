import { creerEspion } from '../../../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideIconsProvider } from '../../../../lucide-icons';
import { MagasinsComponent } from './magasins.component';
import { StockService } from '../../../../api/services/stock.service';
import { ReferentielsService } from '../../../../api/services/referentiels.service';
import { ParametresService } from '../../../../services/parametres.service';
import { DroitsService } from '../../../../services/droits.service';
import { MagasinDto } from '../../../../api/models/magasin-dto';
import { ListeChoix } from '../../../../models/parametres.model';

const CENTRAL: MagasinDto = { id: 'g1', code: 'MAG-CENTRAL', libelle: 'Magasin central', type: 'CENTRAL', actif: true };
const ANCIEN: MagasinDto = { id: 'g2', code: 'MAG-OLD', libelle: 'Ancien dépôt', type: 'CENTRAL', actif: false, motifDesactivation: 'Fermé en 2026' };

/** Stock › Magasins (lot 1 / 1e) : DEPORTE ⇔ site, pas de suppression. */
describe('MagasinsComponent', () => {
  let fixture: ComponentFixture<MagasinsComponent>;
  let stock: jest.Mocked<StockService>;
  let referentiels: jest.Mocked<ReferentielsService>;
  let dialog: { open: jest.Mock };

  beforeEach(async () => {
    stock = creerEspion<StockService>('StockService',
      ['listerMagasins', 'creerMagasin', 'modifierMagasin', 'desactiverMagasin', 'reactiverMagasin']);
    stock.listerMagasins.mockReturnValue(of([CENTRAL, ANCIEN]));
    stock.creerMagasin.mockReturnValue(of(CENTRAL));
    stock.desactiverMagasin.mockReturnValue(of(CENTRAL));
    stock.reactiverMagasin.mockReturnValue(of(ANCIEN));
    referentiels = creerEspion<ReferentielsService>('ReferentielsService', ['rechercherSitesReferentiel']);
    referentiels.rechercherSitesReferentiel.mockReturnValue(of({ content: [{ id: 's1', code: 'S1', nom: 'Site un' }] }));
    const parametres = creerEspion<ParametresService>('ParametresService', ['liste']);
    parametres.liste.mockReturnValue(of({ elements: [] } as unknown as ListeChoix));
    const droits = creerEspion<DroitsService>('DroitsService', ['peut']);
    droits.peut.mockReturnValue(true);
    dialog = { open: jest.fn().mockReturnValue({ afterClosed: () => of({ motif: 'Dépôt fermé définitivement' }) }) };

    await TestBed.configureTestingModule({
      imports: [MagasinsComponent],
      providers: [
        LucideIconsProvider,
        { provide: StockService, useValue: stock },
        { provide: ReferentielsService, useValue: referentiels },
        { provide: ParametresService, useValue: parametres },
        { provide: DroitsService, useValue: droits },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(MagasinsComponent);
    fixture.detectChanges();
  });

  it('liste les magasins actifs, Désactiver ou Réactiver selon l’état, jamais Supprimer', () => {
    expect(stock.listerMagasins).toHaveBeenCalledWith({ actif: true });
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('[data-testid="magasin-desactiver"]').length).toBe(1);
    expect(el.querySelectorAll('[data-testid="magasin-reactiver"]').length).toBe(1);
    expect(el.textContent).not.toContain('Supprimer');
  });

  it('un magasin déporté exige un site ; changer de type efface le site', () => {
    const c = fixture.componentInstance;
    c.nouveau();
    c.saisie = { code: 'MAG-S1', libelle: 'Stock site un', type: 'DEPORTE', siteId: '', remarque: '' };
    expect(c.saisieValide()).toBe(false);
    c.saisie.siteId = 's1';
    expect(c.saisieValide()).toBe(true);
    c.enregistrer();
    expect(stock.creerMagasin).toHaveBeenCalledWith({
      body: { code: 'MAG-S1', libelle: 'Stock site un', type: 'DEPORTE', siteId: 's1', remarque: undefined },
    });
    c.saisie = { code: 'X', libelle: 'Y', type: 'DEPORTE', siteId: 's1', remarque: '' };
    c.saisie.type = 'CENTRAL';
    c.typeChange();
    expect(c.saisie.siteId).toBe('');
  });

  it('désactive avec le motif et réactive', () => {
    const c = fixture.componentInstance;
    c.desactiver(CENTRAL);
    expect(stock.desactiverMagasin).toHaveBeenCalledWith({ id: 'g1', body: { motif: 'Dépôt fermé définitivement' } });
    c.reactiver(ANCIEN);
    expect(stock.reactiverMagasin).toHaveBeenCalledWith({ id: 'g2' });
  });
});
