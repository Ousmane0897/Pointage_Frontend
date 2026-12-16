import { creerEspion } from '../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import {
  DesactivationDialogComponent,
  MOTIF_DESACTIVATION_MIN,
  messageRefusDesactivation,
} from './desactivation-dialog.component';
import { LucideIconsProvider } from '../../lucide-icons';

describe('DesactivationDialogComponent', () => {
  let component: DesactivationDialogComponent;
  let dialogRef: jest.Mocked<MatDialogRef<DesactivationDialogComponent>>;

  beforeEach(() => {
    dialogRef = creerEspion('MatDialogRef', ['close']);
    TestBed.configureTestingModule({
      imports: [DesactivationDialogComponent, NoopAnimationsModule],
      providers: [
        LucideIconsProvider,
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { titre: "Désactiver l'article", libelle: 'ART-1 — Savon' } },
      ],
    });
    const fixture = TestBed.createComponent(DesactivationDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('exige la même longueur de motif que le serveur (10 caractères)', () => {
    expect(MOTIF_DESACTIVATION_MIN).toBe(10);
  });

  it('refuse un motif trop court, espaces de bord non comptés', () => {
    component.motifCtrl.setValue('   court    ');
    component.confirmer();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('renvoie le motif nettoyé, ou null quand on renonce', () => {
    component.motifCtrl.setValue('  Article remplacé par un autre  ');
    component.confirmer();
    expect(dialogRef.close).toHaveBeenCalledWith({ motif: 'Article remplacé par un autre' });
    component.fermer();
    expect(dialogRef.close).toHaveBeenCalledWith(null);
  });

  it('affiche le message du serveur pour un refus (409 ARTICLE_UTILISE)', () => {
    const err = new HttpErrorResponse({
      status: 409,
      error: { error: 'ARTICLE_UTILISE', message: 'Article encore utilisé : stock de 5' },
    });
    expect(messageRefusDesactivation(err)).toBe('Article encore utilisé : stock de 5');
    expect(messageRefusDesactivation(new HttpErrorResponse({ status: 500 }))).toBe('Désactivation impossible.');
  });
});
