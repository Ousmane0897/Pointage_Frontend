import { creerEspion } from '../../../../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import {
  AnnulationPieceDialogComponent,
  MOTIF_ANNULATION_MIN,
} from './annulation-piece-dialog.component';
import { LucideIconsProvider } from '../../../../lucide-icons';

describe('AnnulationPieceDialogComponent', () => {
  let component: AnnulationPieceDialogComponent;
  let dialogRef: jest.Mocked<MatDialogRef<AnnulationPieceDialogComponent>>;

  beforeEach(() => {
    dialogRef = creerEspion('MatDialogRef', ['close']);
    TestBed.configureTestingModule({
      imports: [AnnulationPieceDialogComponent, NoopAnimationsModule],
      providers: [
        LucideIconsProvider,
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { titre: 'Annuler le bon de sortie', reference: 'BS-2026-0001' } },
      ],
    });
    const fixture = TestBed.createComponent(AnnulationPieceDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('exige la même longueur de motif que le serveur (10 caractères)', () => {
    expect(MOTIF_ANNULATION_MIN).toBe(10);
  });

  it('refuse un motif trop court, espaces de bord non comptés', () => {
    component.motifCtrl.setValue('   court    ');
    component.confirmer();
    expect(component.motifCtrl.invalid).toBe(true);
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('renvoie le motif nettoyé', () => {
    component.motifCtrl.setValue('  Bon saisi deux fois  ');
    component.confirmer();
    expect(dialogRef.close).toHaveBeenCalledWith({ motif: 'Bon saisi deux fois' });
  });

  it('renvoie null quand on renonce', () => {
    component.fermer();
    expect(dialogRef.close).toHaveBeenCalledWith(null);
  });
});
