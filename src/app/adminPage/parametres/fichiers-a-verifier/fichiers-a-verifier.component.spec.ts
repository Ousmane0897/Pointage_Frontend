import { creerEspion } from '../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';

import { FichiersAVerifierComponent } from './fichiers-a-verifier.component';
import { FichiersService } from '../../../api/services/fichiers.service';
import { RapprochementFichierDto } from '../../../api/models/rapprochement-fichier-dto';
import { LucideIconsProvider } from '../../../lucide-icons';

/** « Fichiers à vérifier » (lot 1 / 1i) : le serveur filtre et dit qui peut décider. */
describe('FichiersAVerifierComponent', () => {
  let component: FichiersAVerifierComponent;
  let api: jest.Mocked<FichiersService>;
  const cas: RapprochementFichierDto = {
    id: 'r1', motif: 'TYPE_DIVERGENT', fichierId: 'f1', nomOriginal: 'attestation.pdf', mimeType: 'image/png',
    mimeTypeDeclare: 'application/pdf', taille: 70, categorie: 'DOCUMENT_RH', statutFichier: 'ACTIF',
    proprietaireType: 'DOCUMENT_EMPLOYE', actions: ['CONSERVER', 'RETIRER'], peutDecider: true, statut: 'A_TRAITER', version: 3,
  };

  function creer(): HTMLElement {
    const fixture = TestBed.createComponent(FichiersAVerifierComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    api = creerEspion('FichiersService', ['listerFichiersAVerifier', 'deciderFichierAVerifier', 'lireFichier']);
    api.listerFichiersAVerifier.mockReturnValue(of([cas]));
    api.deciderFichierAVerifier.mockReturnValue(of({ ...cas, statut: 'TRAITE' }));
    api.lireFichier.mockReturnValue(of(new Blob(['x'], { type: 'image/png' })));
    TestBed.configureTestingModule({
      imports: [FichiersAVerifierComponent],
      providers: [
        LucideIconsProvider,
        { provide: FichiersService, useValue: api },
        { provide: ToastrService, useValue: creerEspion('ToastrService', ['success', 'error']) },
      ],
    });
    (URL as unknown as { createObjectURL: () => string }).createObjectURL = jest.fn(() => 'blob:essai');
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = jest.fn();
  });

  it('liste les cas à traiter, avec le motif et les deux types', () => {
    const el = creer();
    expect(api.listerFichiersAVerifier).toHaveBeenCalledWith({ statut: 'A_TRAITER' });
    expect(el.querySelectorAll('[data-testid="fichiers-a-verifier-ligne"]').length).toBe(1);
    expect(component.motif(cas)).toBe('Type différent du type annoncé');
    expect(component.types(cas)).toBe('image/png (annoncé : application/pdf)');
    expect(el.querySelector('[data-testid="fichiers-a-verifier-decider"]')).not.toBeNull();
  });

  it('cache « Décider » quand le serveur ne le permet pas', () => {
    api.listerFichiersAVerifier.mockReturnValue(of([{ ...cas, peutDecider: false }]));
    const el = creer();
    expect(el.querySelector('[data-testid="fichiers-a-verifier-decider"]')).toBeNull();
  });

  it('exige une action et un motif de 10 caractères, puis envoie la version du cas', () => {
    creer();
    component.ouvrir(cas);
    expect(component.decisionValide()).toBe(false);
    component.decision = { action: 'RETIRER', motif: 'court' };
    expect(component.decisionValide()).toBe(false);
    component.decision = { action: 'RETIRER', motif: '  Document illisible, à redemander  ' };
    component.decider();
    expect(api.deciderFichierAVerifier).toHaveBeenCalledWith({
      id: 'r1', body: { action: 'RETIRER', motif: 'Document illisible, à redemander', version: 3 },
    });
    expect(component.courant).toBeNull();
    expect(api.listerFichiersAVerifier).toHaveBeenCalledTimes(2);
  });

  it("garde le panneau ouvert et affiche le refus du serveur (409)", () => {
    api.deciderFichierAVerifier.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { message: 'Cas déjà tranché' },
    })));
    creer();
    component.ouvrir(cas);
    component.decision = { action: 'CONSERVER', motif: 'Contenu vérifié, conforme' };
    component.decider();
    expect(component.courant).not.toBeNull();
    expect(component.erreurDecision).toBe('Cas déjà tranché');
  });

  it('présélectionne la seule action permise (trop volumineux : conserver)', () => {
    creer();
    component.ouvrir({ ...cas, motif: 'TROP_VOLUMINEUX', actions: ['CONSERVER'] });
    expect(component.decision.action).toBe('CONSERVER');
  });

  it('lit le fichier avec le jeton pour le voir, et bascule sur les cas traités', () => {
    creer();
    component.voir(cas);
    expect(api.lireFichier).toHaveBeenCalledWith({ id: 'f1' });
    expect(component.apercu?.image).toBe(true);
    component.basculerTraites();
    expect(api.listerFichiersAVerifier).toHaveBeenLastCalledWith({ statut: 'TRAITE' });
  });
});
