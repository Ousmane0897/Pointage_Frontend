import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { SecuriteComponent } from './securite.component';
import { ParametresSecuriteService } from '../../../api/services/parametres-securite.service';
import { DeveloppementService } from '../../../api/services/developpement.service';
import { DroitsService } from '../../../services/droits.service';
import { EtatSecuriteDto } from '../../../api/models/etat-securite-dto';

/** Sécurité et SMS (lot 1 / 1k) : état, message sans fournisseur, conditions de branchement, SMS factices. */
describe('SecuriteComponent', () => {
  let fixture: ComponentFixture<SecuriteComponent>;
  let etat: EtatSecuriteDto;
  let peutJournaux: boolean;
  let developpement: { listerSmsDeveloppement: jest.Mock };

  const el = (id: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  const creer = async () => {
    developpement = { listerSmsDeveloppement: jest.fn().mockReturnValue(of([
      { id: 's1', le: '2026-12-29T10:00:00', numero: '+221770000001', message: 'Code : 123456' },
    ])) };
    await TestBed.configureTestingModule({
      imports: [SecuriteComponent],
      providers: [
        { provide: ParametresSecuriteService, useValue: { lireEtatSecurite: () => of(etat) } },
        { provide: DeveloppementService, useValue: developpement },
        { provide: DroitsService, useValue: { peut: (cle: string) => cle === 'parametres.journaux' && peutJournaux } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SecuriteComponent);
    fixture.detectChanges();
  };

  beforeEach(() => {
    peutJournaux = true;
    etat = {
      fournisseurSms: 'aucun', fournisseurDisponible: false,
      doubleAuthentificationDemandee: true, doubleAuthentificationEffective: false, raison: 'aucun fournisseur SMS',
      comptesExigeant: 3, comptesSansNumero: 1, comptesDirectionAvecNumero: 1, conditionsBranchementReunies: false,
      sansNumero: [{ compteId: 'c1', nomComplet: 'Awa Ndiaye', profils: ['COMPTABLE'] }],
    };
  });

  it('sans fournisseur : message clair, conditions non réunies, comptes sans numéro listés', async () => {
    await creer();

    expect(el('securite-sans-fournisseur')).not.toBeNull();
    expect(el('securite-fournisseur')?.textContent).toContain('aucun');
    expect(el('securite-sans-numero')?.textContent?.trim()).toBe('1');
    expect(el('securite-direction-avec-numero')?.textContent).toContain('au moins 2');
    expect(el('securite-conditions')?.textContent).toContain('non réunies');
    expect(el('securite-compte-sans-numero')?.textContent).toContain('Awa Ndiaye');
  });

  it('conditions réunies : pas de message d’absence de fournisseur', async () => {
    etat = { ...etat, fournisseurSms: 'orange', fournisseurDisponible: true, comptesSansNumero: 0, sansNumero: [],
      comptesDirectionAvecNumero: 2, conditionsBranchementReunies: true };
    await creer();

    expect(el('securite-sans-fournisseur')).toBeNull();
    expect(el('securite-conditions')?.textContent).toContain('réunies');
  });

  it('SMS de développement hors production, avec parametres.journaux', async () => {
    await creer();

    expect(el('sms-developpement')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-testid="sms-ligne"]').length).toBe(1);
  });

  it('SMS de développement masqués sans parametres.journaux', async () => {
    peutJournaux = false;
    await creer();

    expect(el('sms-developpement')).toBeNull();
    expect(developpement.listerSmsDeveloppement).not.toHaveBeenCalled();
  });
});
