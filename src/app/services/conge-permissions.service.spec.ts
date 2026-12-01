import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CongePermissionsService } from './conge-permissions.service';
import { CongeService } from './conge.service';
import { LoginService } from './login.service';
import {
  DemandeConge,
  MonProfilConge,
  NiveauValidation,
  StatutDemande,
} from '../models/conge.model';

describe('CongePermissionsService', () => {
  let service: CongePermissionsService;
  let login: jest.Mocked<LoginService>;
  let conges: jest.Mocked<CongeService>;

  const MOI = 'emp-moi';

  const demande = (
    statut: StatutDemande,
    extra: Partial<DemandeConge> = {},
  ): DemandeConge => ({
    id: 'd1',
    employeId: 'emp-autre',
    type: 'ANNUEL',
    dateDebut: '2026-08-10',
    dateFin: '2026-08-14',
    statut,
    ...extra,
  });

  const profil = (
    niveauxValidables: NiveauValidation[],
    employeId: string | undefined = MOI,
  ): MonProfilConge => ({
    employeId,
    email: 'moi@cleanic.sn',
    niveauxValidables,
  });

  /** Connecte un rôle et résout (ou non) le profil métier. */
  const connecte = (role: string, p: MonProfilConge | null = profil([])) => {
    login.getUserRole.mockReturnValue(role);
    conges.getMonProfil.mockReturnValue(
      p ? of(p) : throwError(() => ({ status: 404 })),
    );
    service.charger().subscribe();
  };

  beforeEach(() => {
    login = creerEspion<LoginService>('LoginService', ['getUserRole', 'getUserEmail']);
    conges = creerEspion<CongeService>('CongeService', ['getMonProfil']);
    TestBed.configureTestingModule({
      providers: [
        { provide: LoginService, useValue: login },
        { provide: CongeService, useValue: conges },
      ],
    });
    service = TestBed.inject(CongePermissionsService);
  });

  describe('peutValiderParMoi fait autorité', () => {
    it('autorise même si le rôle ne le permettrait pas', () => {
      connecte('BACKOFFICE');
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH', { peutValiderParMoi: true })))
        .toBe(true);
    });

    it('refuse même pour un SUPERADMIN', () => {
      connecte('SUPERADMIN');
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG', { peutValiderParMoi: false })))
        .toBe(false);
    });
  });

  describe('SUPERADMIN (Direction générale)', () => {
    beforeEach(() => connecte('SUPERADMIN', profil(['DIRECTION_GENERALE'])));

    it('valide les trois niveaux', () => {
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_SUPERIEUR'))).toBe(true);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH'))).toBe(true);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG'))).toBe(true);
    });

    it('est reconnu comme Direction générale', () => {
      expect(service.estDirectionGenerale()).toBe(true);
    });

    it('peut créer pour autrui et annuler la demande d’un tiers', () => {
      expect(service.peutCreerPourAutrui()).toBe(true);
      expect(service.peutAnnuler(demande('EN_ATTENTE_RH'))).toBe(true);
    });
  });

  describe('RH', () => {
    beforeEach(() => connecte('RH', profil(['RH'])));

    it('valide le niveau 2 uniquement', () => {
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH'))).toBe(true);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_SUPERIEUR'))).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG'))).toBe(false);
    });

    it('peut créer pour autrui', () => {
      expect(service.peutCreerPourAutrui()).toBe(true);
    });
  });

  describe('EXPLOITATION', () => {
    beforeEach(() => connecte('EXPLOITATION', profil(['SUPERIEUR'])));

    it('peut créer pour autrui — la liste sera bornée serveur à ses subordonnés', () => {
      expect(service.estExploitation()).toBe(true);
      expect(service.peutCreerPourAutrui()).toBe(true);
    });

    it('ne voit pas pour autant tous les congés en lecture', () => {
      expect(service.voitTousLesConges()).toBe(false);
    });

    it('ne valide ni le niveau RH ni le niveau Direction', () => {
      const d = { superieurHierarchiqueId: MOI };
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH', d))).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG', d))).toBe(false);
    });
  });

  describe('supérieur hiérarchique (sans rôle particulier)', () => {
    beforeEach(() => connecte('BACKOFFICE', profil(['SUPERIEUR'])));

    it('valide le niveau 1 de ses subordonnés seulement', () => {
      const mien = demande('EN_ATTENTE_SUPERIEUR', { superieurHierarchiqueId: MOI });
      const autre = demande('EN_ATTENTE_SUPERIEUR', { superieurHierarchiqueId: 'emp-x' });
      expect(service.peutValiderNiveau(mien)).toBe(true);
      expect(service.peutValiderNiveau(autre)).toBe(false);
    });

    it('ne valide ni le niveau RH ni le niveau Direction', () => {
      const d = { superieurHierarchiqueId: MOI };
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH', d))).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG', d))).toBe(false);
    });

    it('ne peut pas créer pour autrui — être manager ne suffit pas, seul le rôle ouvre le droit', () => {
      expect(service.peutCreerPourAutrui()).toBe(false);
    });

    it('accède à la file de validation via ses niveaux validables', () => {
      expect(service.peutAccederFileValidation()).toBe(true);
    });
  });

  describe('employé sans habilitation', () => {
    beforeEach(() => connecte('BACKOFFICE', profil([])));

    it('ne valide aucun niveau', () => {
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_SUPERIEUR'))).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH'))).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG'))).toBe(false);
    });

    it('n’accède pas à la file de validation', () => {
      expect(service.peutAccederFileValidation()).toBe(false);
    });

    it('annule sa propre demande mais pas celle d’un tiers', () => {
      expect(service.peutAnnuler(demande('EN_ATTENTE_RH', { employeId: MOI }))).toBe(true);
      expect(service.peutAnnuler(demande('EN_ATTENTE_RH'))).toBe(false);
    });
  });

  describe('statuts terminaux', () => {
    beforeEach(() => connecte('SUPERADMIN', profil(['DIRECTION_GENERALE'])));

    (['APPROUVE', 'REFUSE', 'ANNULE'] as StatutDemande[]).forEach(statut => {
      it(`n’autorise ni validation ni annulation sur ${statut}`, () => {
        expect(service.peutValiderNiveau(demande(statut))).toBe(false);
        expect(service.peutAnnuler(demande(statut))).toBe(false);
      });
    });
  });

  describe('legacy EN_ATTENTE', () => {
    it('est traité comme le niveau supérieur', () => {
      connecte('BACKOFFICE', profil(['SUPERIEUR']));
      expect(service.peutValiderNiveau(demande('EN_ATTENTE', { superieurHierarchiqueId: MOI })))
        .toBe(true);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE', { superieurHierarchiqueId: 'x' })))
        .toBe(false);
    });
  });

  describe('profil non résolu (backend indisponible)', () => {
    beforeEach(() => connecte('BACKOFFICE', null));

    it('reste permissif sur le niveau 1 — le serveur tranchera', () => {
      expect(service.profilResolu()).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_SUPERIEUR'))).toBe(true);
      expect(service.peutAnnuler(demande('EN_ATTENTE_SUPERIEUR'))).toBe(true);
    });

    it('reste strict sur les niveaux gouvernés par un rôle', () => {
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH'))).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG'))).toBe(false);
    });

    it('laisse la file de validation s’ouvrir', () => {
      expect(service.peutAccederFileValidation()).toBe(true);
    });
  });

  describe('périmètre de lecture (affichage seulement)', () => {
    it('RH et Direction générale voient tous les congés', () => {
      connecte('RH');
      expect(service.voitTousLesConges()).toBe(true);
      expect(service.voitPlusieursEmployes()).toBe(true);

      connecte('SUPERADMIN', profil(['DIRECTION_GENERALE']));
      expect(service.voitTousLesConges()).toBe(true);
    });

    it('un agent sans subordonné ne voit que les siens', () => {
      connecte('BACKOFFICE', profil([]));
      expect(service.voitTousLesConges()).toBe(false);
      expect(service.voitPlusieursEmployes()).toBe(false);
    });

    it('un supérieur hiérarchique voit plusieurs employés sans tout voir', () => {
      connecte('BACKOFFICE', profil(['SUPERIEUR']));
      expect(service.voitTousLesConges()).toBe(false);
      expect(service.voitPlusieursEmployes()).toBe(true);
    });

    it('profil non résolu ⇒ restrictif (parti pris inverse du reste du service)', () => {
      connecte('BACKOFFICE', null);
      expect(service.voitPlusieursEmployes()).toBe(false);
    });
  });
});
