import { creerEspion } from '../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';

import { PiecesJointesComponent } from './pieces-jointes.component';
import { controlerFichier, formaterTaille, messageErreurFichier } from './fichiers.util';
import { FichiersService } from '../../api/services/fichiers.service';
import { FichierDto } from '../../api/models/fichier-dto';
import { DroitsService } from '../../services/droits.service';
import { ParametresService } from '../../services/parametres.service';
import { LucideIconsProvider } from '../../lucide-icons';

/** Pièces jointes d'un propriétaire (lot 1 / 1i, F007) : tout passe par `/api/fichiers`, avec le jeton. */
describe('PiecesJointesComponent', () => {
  let component: PiecesJointesComponent;
  let api: jest.Mocked<FichiersService>;
  let droits: jest.Mocked<DroitsService>;
  let dialog: jest.Mocked<MatDialog>;
  let toastr: jest.Mocked<ToastrService>;

  const libre: FichierDto = {
    id: 'f1', nomOriginal: 'note.pdf', mimeType: 'application/pdf', taille: 2048, categorie: 'AUTRE',
    statut: 'ACTIF', libre: true, creeParNom: 'Awa Diop',
  };
  const photo: FichierDto = {
    id: 'f2', nomOriginal: 'photo.png', mimeType: 'image/png', taille: 10, categorie: 'PHOTO', statut: 'ACTIF', libre: false,
  };

  function creer(categorie: 'AUTRE' | null = 'AUTRE', lectureSeule = false): HTMLElement {
    const fixture = TestBed.createComponent(PiecesJointesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('proprietaireType', 'ARTICLE');
    fixture.componentRef.setInput('proprietaireId', 'a1');
    fixture.componentRef.setInput('categorie', categorie);
    fixture.componentRef.setInput('lectureSeule', lectureSeule);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function fichier(nom: string, type: string, taille = 100): File {
    const f = new File(['x'], nom, { type });
    Object.defineProperty(f, 'size', { value: taille });
    return f;
  }

  function evenement(f: File): Event {
    return { target: { files: [f], value: 'C:\\fakepath\\' + f.name } } as unknown as Event;
  }

  beforeEach(() => {
    api = creerEspion('FichiersService', ['listerFichiers', 'deposerFichier', 'remplacerFichier', 'retirerFichier', 'lireFichier']);
    api.listerFichiers.mockReturnValue(of([libre, photo]));
    api.deposerFichier.mockReturnValue(of(libre));
    api.remplacerFichier.mockReturnValue(of(libre));
    api.retirerFichier.mockReturnValue(of({ ...libre, statut: 'RETIRE' }));
    api.lireFichier.mockReturnValue(of(new Blob(['%PDF'], { type: 'application/pdf' })));
    droits = creerEspion('DroitsService', ['peut']);
    droits.peut.mockReturnValue(true);
    dialog = creerEspion('MatDialog', ['open']);
    toastr = creerEspion('ToastrService', ['success', 'error', 'warning']);
    const parametres = creerEspion('ParametresService', ['valeurs']);
    parametres.valeurs.mockReturnValue(of({ 'fichiers.tailleMaxMo': 10 }));
    TestBed.configureTestingModule({
      imports: [PiecesJointesComponent],
      providers: [
        LucideIconsProvider,
        { provide: FichiersService, useValue: api },
        { provide: DroitsService, useValue: droits },
        { provide: ParametresService, useValue: parametres },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastrService, useValue: toastr },
      ],
    });
    (URL as unknown as { createObjectURL: () => string }).createObjectURL = jest.fn(() => 'blob:essai');
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = jest.fn();
  });

  it('liste les fichiers du propriétaire, historique fermé par défaut', () => {
    const el = creer();
    expect(api.listerFichiers).toHaveBeenCalledWith({ proprietaireType: 'ARTICLE', proprietaireId: 'a1', historique: false });
    expect(el.querySelectorAll('[data-testid="pieces-jointes-ligne"]').length).toBe(2);
    expect(component.maxMo).toBe(10);
  });

  it("ouvre l'écriture avec la SAISIE de la sous-rubrique du propriétaire", () => {
    const el = creer();
    expect(droits.peut).toHaveBeenCalledWith('stock.catalogue', 'SAISIE');
    expect(el.querySelector('[data-testid="pieces-jointes-deposer"]')).not.toBeNull();
    // Seule la pièce libre se remplace ou se retire ici ; la photo se change depuis la fiche.
    expect(el.querySelectorAll('[data-testid="pieces-jointes-retirer"]').length).toBe(1);
  });

  it("reste en lecture sans le droit, sans catégorie ou en lecture seule", () => {
    droits.peut.mockReturnValue(false);
    let el = creer();
    expect(el.querySelector('[data-testid="pieces-jointes-deposer"]')).toBeNull();
    droits.peut.mockReturnValue(true);
    el = creer(null);
    expect(el.querySelector('[data-testid="pieces-jointes-deposer"]')).toBeNull();
    el = creer('AUTRE', true);
    expect(el.querySelector('[data-testid="pieces-jointes-retirer"]')).toBeNull();
  });

  it('dépose un fichier admis, puis recharge la liste', () => {
    creer();
    const f = fichier('devis.pdf', 'application/pdf');
    component.choisir(evenement(f));
    expect(api.deposerFichier).toHaveBeenCalledWith({
      proprietaireType: 'ARTICLE', proprietaireId: 'a1', categorie: 'AUTRE', body: { fichier: f },
    });
    expect(api.listerFichiers).toHaveBeenCalledTimes(2);
    expect(toastr.success).toHaveBeenCalled();
  });

  it("refuse avant l'envoi un type hors catégorie ou un fichier trop gros", () => {
    creer();
    component.choisir(evenement(fichier('note.txt', 'text/plain')));
    component.choisir(evenement(fichier('gros.pdf', 'application/pdf', 11 * 1024 * 1024)));
    expect(api.deposerFichier).not.toHaveBeenCalled();
    expect(toastr.warning).toHaveBeenCalledTimes(2);
  });

  it('affiche le refus du serveur (415 TYPE_NON_ADMIS)', () => {
    api.deposerFichier.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 415, error: { error: 'TYPE_NON_ADMIS', message: 'Type reconnu text/plain non admis' },
    })));
    creer();
    component.choisir(evenement(fichier('faux.pdf', 'application/pdf')));
    expect(toastr.error).toHaveBeenCalledWith('Type reconnu text/plain non admis');
  });

  it('remplace une pièce libre par la route de remplacement', () => {
    creer();
    const f = fichier('v2.pdf', 'application/pdf');
    component.choisir(evenement(f), libre);
    expect(api.remplacerFichier).toHaveBeenCalledWith({ id: 'f1', body: { fichier: f } });
    expect(api.deposerFichier).not.toHaveBeenCalled();
  });

  it('retire avec le motif du dialogue, et ne fait rien si on renonce', () => {
    creer();
    dialog.open.mockReturnValue({ afterClosed: () => of(null) } as never);
    component.retirer(libre);
    expect(api.retirerFichier).not.toHaveBeenCalled();
    dialog.open.mockReturnValue({ afterClosed: () => of({ motif: 'Pièce en double, erreur' }) } as never);
    component.retirer(libre);
    expect(api.retirerFichier).toHaveBeenCalledWith({ id: 'f1', body: { motif: 'Pièce en double, erreur' } });
  });

  it("lit le contenu avec le jeton (blob) pour l'aperçu et le téléchargement", () => {
    creer();
    component.ouvrirApercu(libre);
    expect(api.lireFichier).toHaveBeenCalledWith({ id: 'f1' });
    expect(component.apercu?.image).toBe(false);
    component.telecharger(libre);
    expect(api.lireFichier).toHaveBeenCalledWith({ id: 'f1', telecharger: true });
    component.fermerApercu();
    expect(component.apercu).toBeNull();
  });

  it("affiche l'historique sur demande", () => {
    creer();
    component.basculerHistorique();
    expect(api.listerFichiers).toHaveBeenLastCalledWith({ proprietaireType: 'ARTICLE', proprietaireId: 'a1', historique: true });
  });

  it('outils : contrôle, taille lisible, message de repli', () => {
    expect(controlerFichier(fichier('a.png', 'image/png'), 'PHOTO', 10)).toBeNull();
    expect(controlerFichier(fichier('a.pdf', 'application/pdf'), 'PHOTO', 10)).toContain('non admis');
    expect(controlerFichier(fichier('a.bin', ''), 'FDS', undefined)).toBeNull();
    expect(formaterTaille(2048)).toBe('2 Ko');
    expect(messageErreurFichier(new HttpErrorResponse({ status: 413 }))).toContain('taille maximale');
  });
});
