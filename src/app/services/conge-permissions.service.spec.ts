import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CongePermissionsService } from './conge-permissions.service';
import { CongeService } from './conge.service';
import { DroitsService } from './droits.service';
import { MoiService } from '../api/services/moi.service';
import { MoiDroitsDto } from '../api/models/moi-droits-dto';
import {
  DemandeConge,
  MonProfilConge,
  NiveauValidation,
  StatutDemande,
} from '../models/conge.model';

describe('CongePermissionsService', () => {
  let service: CongePermissionsService;
  let droits: DroitsService;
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

  /**
   * Lot 1 / 1g : plus de rôle. Chaque ancien rôle devient les droits qui lui correspondent
   * côté serveur (`CongeIdentiteService`), posés dans le vrai `DroitsService`.
   */
  const DROITS: Record<string, MoiDroitsDto> = {
    // Direction générale : droit sensible VALIDER_EN_DERNIER (ancien SUPERADMIN).
    DIRECTION: { droits: { 'rh.conges': 'LECTURE' }, sensibles: ['VALIDER_EN_DERNIER'] },
    // RH : VALIDATION sur rh.conges.
    RH: { droits: { 'rh.conges': 'VALIDATION' } },
    // Dépôt pour ses subordonnés : SAISIE sur rh.congesEquipe (ancien EXPLOITATION).
    EQUIPE: { droits: { 'rh.congesEquipe': 'SAISIE' } },
    // Aucun droit particulier sur les congés (ancien BACKOFFICE).
    SANS_DROIT: { droits: { 'stock.catalogue': 'LECTURE' } },
  };

  /** Pose les droits d'un profil et résout (ou non) le profil métier. */
  const connecte = (cle: keyof typeof DROITS, p: MonProfilConge | null = profil([])) => {
    droits.droits$.next(DROITS[cle]);
    conges.getMonProfil.mockReturnValue(
      p ? of(p) : throwError(() => ({ status: 404 })),
    );
    service.charger().subscribe();
  };

  beforeEach(() => {
    conges = creerEspion<CongeService>('CongeService', ['getMonProfil']);
    TestBed.configureTestingModule({
      providers: [
        { provide: MoiService, useValue: { droits: jest.fn() } },
        { provide: CongeService, useValue: conges },
      ],
    });
    droits = TestBed.inject(DroitsService);
    service = TestBed.inject(CongePermissionsService);
  });

  describe('peutValiderParMoi fait autorité', () => {
    it('autorise même si les droits ne le permettraient pas', () => {
      connecte('SANS_DROIT');
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH', { peutValiderParMoi: true })))
        .toBe(true);
    });

    it('refuse même pour la Direction générale', () => {
      connecte('DIRECTION');
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG', { peutValiderParMoi: false })))
        .toBe(false);
    });
  });

  describe('Direction générale (VALIDER_EN_DERNIER)', () => {
    beforeEach(() => connecte('DIRECTION', profil(['DIRECTION_GENERALE'])));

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

  describe('RH (VALIDATION sur rh.conges)', () => {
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

  describe('dépôt pour l’équipe (SAISIE sur rh.congesEquipe)', () => {
    beforeEach(() => connecte('EQUIPE', profil(['SUPERIEUR'])));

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
    beforeEach(() => connecte('SANS_DROIT', profil(['SUPERIEUR'])));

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

    it('ne peut pas créer pour autrui — être manager ne suffit pas, seul rh.congesEquipe ouvre le droit', () => {
      expect(service.peutCreerPourAutrui()).toBe(false);
    });

    it('accède à la file de validation via ses niveaux validables', () => {
      expect(service.peutAccederFileValidation()).toBe(true);
    });
  });

  describe('employé sans habilitation', () => {
    beforeEach(() => connecte('SANS_DROIT', profil([])));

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
    beforeEach(() => connecte('DIRECTION', profil(['DIRECTION_GENERALE'])));

    (['APPROUVE', 'REFUSE', 'ANNULE'] as StatutDemande[]).forEach(statut => {
      it(`n’autorise ni validation ni annulation sur ${statut}`, () => {
        expect(service.peutValiderNiveau(demande(statut))).toBe(false);
        expect(service.peutAnnuler(demande(statut))).toBe(false);
      });
    });
  });

  describe('legacy EN_ATTENTE', () => {
    it('est traité comme le niveau supérieur', () => {
      connecte('SANS_DROIT', profil(['SUPERIEUR']));
      expect(service.peutValiderNiveau(demande('EN_ATTENTE', { superieurHierarchiqueId: MOI })))
        .toBe(true);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE', { superieurHierarchiqueId: 'x' })))
        .toBe(false);
    });
  });

  describe('profil non résolu (backend indisponible)', () => {
    beforeEach(() => connecte('SANS_DROIT', null));

    it('reste permissif sur le niveau 1 — le serveur tranchera', () => {
      expect(service.profilResolu()).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_SUPERIEUR'))).toBe(true);
      expect(service.peutAnnuler(demande('EN_ATTENTE_SUPERIEUR'))).toBe(true);
    });

    it('reste strict sur les niveaux gouvernés par un droit', () => {
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH'))).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_DG'))).toBe(false);
    });

    it('laisse la file de validation s’ouvrir', () => {
      expect(service.peutAccederFileValidation()).toBe(true);
    });
  });

  describe('niveaux exigés (comme CongeIdentiteService côté serveur)', () => {
    it('LECTURE ou SAISIE sur rh.conges ne fait pas un RH', () => {
      droits.droits$.next({ droits: { 'rh.conges': 'SAISIE' } });
      expect(service.estRh()).toBe(false);
      droits.droits$.next({ droits: { 'rh.conges': 'TOUT' } });
      expect(service.estRh()).toBe(true);
    });

    it('LECTURE sur rh.congesEquipe ne permet pas de déposer pour l’équipe', () => {
      droits.droits$.next({ droits: { 'rh.congesEquipe': 'LECTURE' } });
      expect(service.estExploitation()).toBe(false);
      expect(service.peutCreerPourAutrui()).toBe(false);
    });

    it('hors session (droits vidés), plus rien n’est accordé', () => {
      connecte('RH', profil(['RH']));
      droits.vider();
      expect(service.estRh()).toBe(false);
      expect(service.peutValiderNiveau(demande('EN_ATTENTE_RH'))).toBe(false);
    });
  });

  describe('périmètre de lecture (affichage seulement)', () => {
    it('RH et Direction générale voient tous les congés', () => {
      connecte('RH');
      expect(service.voitTousLesConges()).toBe(true);
      expect(service.voitPlusieursEmployes()).toBe(true);

      connecte('DIRECTION', profil(['DIRECTION_GENERALE']));
      expect(service.voitTousLesConges()).toBe(true);
    });

    it('un agent sans subordonné ne voit que les siens', () => {
      connecte('SANS_DROIT', profil([]));
      expect(service.voitTousLesConges()).toBe(false);
      expect(service.voitPlusieursEmployes()).toBe(false);
    });

    it('un supérieur hiérarchique voit plusieurs employés sans tout voir', () => {
      connecte('SANS_DROIT', profil(['SUPERIEUR']));
      expect(service.voitTousLesConges()).toBe(false);
      expect(service.voitPlusieursEmployes()).toBe(true);
    });

    it('profil non résolu ⇒ restrictif (parti pris inverse du reste du service)', () => {
      connecte('SANS_DROIT', null);
      expect(service.voitPlusieursEmployes()).toBe(false);
    });
  });
});
