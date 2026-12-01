import { creerEspion } from '../../testing/espions';
import { TestBed } from '@angular/core/testing';

import { StockV2BonPermissionsService } from './stock-v2-bon-permissions.service';
import { LoginService } from './login.service';
import { BonSortie } from '../models/stock-v2-bon-sortie.model';
import { StatutBon } from '../models/stock-v2-workflow.model';

describe('StockV2BonPermissionsService', () => {
  let service: StockV2BonPermissionsService;
  let login: jest.Mocked<LoginService>;

  const bon = (creeParEmail: string | undefined, statut: StatutBon = 'BROUILLON'): BonSortie => ({
    id: 'b1',
    type: 'CONSOMMATION_INTERNE',
    date: '2026-07-29',
    siteSourceId: 's1',
    destinataire: { type: 'SITE', siteId: 's2' },
    lignes: [],
    statut,
    creeParEmail,
  });

  const connecte = (role: string, email: string | null) => {
    login.getUserRole.mockReturnValue(role);
    login.getUserEmail.mockReturnValue(email);
  };

  beforeEach(() => {
    login = creerEspion<LoginService>('LoginService', ['getUserRole', 'getUserEmail']);
    TestBed.configureTestingModule({
      providers: [{ provide: LoginService, useValue: login }],
    });
    service = TestBed.inject(StockV2BonPermissionsService);
  });

  describe('SUPERADMIN', () => {
    beforeEach(() => connecte('SUPERADMIN', 'boss@cleanic.sn'));

    it('peut soumettre et valider', () => {
      expect(service.peutSoumettre()).toBe(true);
      expect(service.peutValider()).toBe(true);
    });

    it('peut consulter, modifier et abandonner le brouillon d’un autre', () => {
      const b = bon('agent@cleanic.sn');
      expect(service.peutConsulter(b)).toBe(true);
      expect(service.peutModifier(b)).toBe(true);
      expect(service.peutAbandonner(b)).toBe(true);
    });

    it('peut annuler un bon EFFECTIF, et seulement celui-là', () => {
      expect(service.peutAnnuler(bon('agent@cleanic.sn', 'EFFECTIF'))).toBe(true);
      (['BROUILLON', 'SOUMIS', 'VALIDE', 'REFUSE', 'ANNULE', 'ABANDONNE'] as StatutBon[]).forEach(statut =>
        expect({ statut, annulable: service.peutAnnuler(bon('agent@cleanic.sn', statut)) }).toEqual({ statut, annulable: false }));
    });

    it('n’offre jamais abandon et annulation ensemble', () => {
      (['BROUILLON', 'SOUMIS', 'VALIDE', 'EFFECTIF', 'REFUSE', 'ANNULE', 'ABANDONNE'] as StatutBon[]).forEach(statut => {
        const b = bon('agent@cleanic.sn', statut);
        expect({ statut, lesDeux: service.peutAbandonner(b) && service.peutAnnuler(b) }).toEqual({ statut, lesDeux: false });
      });
    });

    it('ne peut plus rien faire sur un bon annulé ou abandonné', () => {
      (['ANNULE', 'ABANDONNE'] as StatutBon[]).forEach(statut => {
        const b = bon('agent@cleanic.sn', statut);
        expect(service.peutModifier(b)).toBe(false);
        expect(service.peutAbandonner(b)).toBe(false);
        expect(service.peutSoumettreBon(b)).toBe(false);
        expect(service.peutReprendre(b)).toBe(false);
        expect(service.peutAnnuler(b)).toBe(false);
      });
    });
  });

  describe('CONTROLEUR_STOCK', () => {
    beforeEach(() => connecte('CONTROLEUR_STOCK', 'ctrl@cleanic.sn'));

    it('peut soumettre mais pas valider', () => {
      expect(service.peutSoumettre()).toBe(true);
      expect(service.peutValider()).toBe(false);
    });

    it('peut consulter et modifier le bon d’un autre', () => {
      const b = bon('agent@cleanic.sn');
      expect(service.peutConsulter(b)).toBe(true);
      expect(service.peutModifier(b)).toBe(true);
    });

    it('ne peut pas annuler un bon effectif', () => {
      expect(service.peutAnnuler(bon('agent@cleanic.sn', 'EFFECTIF'))).toBe(false);
    });
  });

  describe('profil lambda', () => {
    beforeEach(() => connecte('MAGASINIER', 'agent@cleanic.sn'));

    it('ne peut ni soumettre ni valider', () => {
      expect(service.peutSoumettre()).toBe(false);
      expect(service.peutValider()).toBe(false);
    });

    it('peut consulter, modifier et abandonner son propre brouillon', () => {
      const b = bon('agent@cleanic.sn');
      expect(service.estProprietaire(b)).toBe(true);
      expect(service.peutConsulter(b)).toBe(true);
      expect(service.peutModifier(b)).toBe(true);
      expect(service.peutAbandonner(b)).toBe(true);
    });

    it('propriété insensible à la casse et aux espaces', () => {
      expect(service.estProprietaire(bon('  Agent@Cleanic.SN '))).toBe(true);
    });

    it('ne peut rien faire sur le bon d’un autre', () => {
      const b = bon('autre@cleanic.sn');
      expect(service.estProprietaire(b)).toBe(false);
      expect(service.peutConsulter(b)).toBe(false);
      expect(service.peutModifier(b)).toBe(false);
      expect(service.peutAbandonner(b)).toBe(false);
    });

    it('peut soumettre son propre brouillon, sans être habilité par son rôle', () => {
      // Sans cela, un bon repris après refus serait corrigé mais jamais renvoyé.
      expect(service.peutSoumettre()).toBe(false);
      expect(service.peutSoumettreBon(bon('agent@cleanic.sn'))).toBe(true);
    });

    it('ne peut pas soumettre le brouillon d’un autre', () => {
      expect(service.peutSoumettreBon(bon('autre@cleanic.sn'))).toBe(false);
    });

    it('ne peut pas modifier un bon déjà soumis', () => {
      expect(service.peutModifier(bon('agent@cleanic.sn', 'SOUMIS'))).toBe(false);
    });

    it('peut reprendre son propre bon refusé', () => {
      expect(service.peutReprendre(bon('agent@cleanic.sn', 'REFUSE'))).toBe(true);
    });

    it('ne peut jamais annuler, même son propre bon effectif', () => {
      // Le repli permissif sur la propriété ne doit pas ouvrir une action gouvernée par le rôle.
      expect(service.peutAnnuler(bon('agent@cleanic.sn', 'EFFECTIF'))).toBe(false);
      expect(service.peutAnnuler(bon(undefined, 'EFFECTIF'))).toBe(false);
    });

    it('ne peut reprendre ni un bon d’un autre, ni un bon non refusé', () => {
      expect(service.peutReprendre(bon('autre@cleanic.sn', 'REFUSE'))).toBe(false);
      expect(service.peutReprendre(bon('agent@cleanic.sn', 'BROUILLON'))).toBe(false);
      expect(service.peutReprendre(bon('agent@cleanic.sn', 'SOUMIS'))).toBe(false);
      expect(service.peutReprendre(bon('agent@cleanic.sn', 'EFFECTIF'))).toBe(false);
    });
  });

  describe('repli transitoire — creeParEmail absent', () => {
    it('propriété acquise pour ne pas verrouiller avant livraison backend', () => {
      connecte('MAGASINIER', 'agent@cleanic.sn');
      const b = bon(undefined);
      expect(service.estProprietaire(b)).toBe(true);
      expect(service.peutModifier(b)).toBe(true);
    });

    it('la propriété acquise ouvre aussi la soumission et la reprise', () => {
      // Contrepartie assumée du repli : à retirer en même temps que lui.
      connecte('MAGASINIER', 'agent@cleanic.sn');
      expect(service.peutSoumettreBon(bon(undefined))).toBe(true);
      expect(service.peutReprendre(bon(undefined, 'REFUSE'))).toBe(true);
    });

    it('mais les restrictions purement par rôle restent actives', () => {
      connecte('MAGASINIER', 'agent@cleanic.sn');
      expect(service.peutSoumettre()).toBe(false);
      expect(service.peutValider()).toBe(false);
    });
  });
});
