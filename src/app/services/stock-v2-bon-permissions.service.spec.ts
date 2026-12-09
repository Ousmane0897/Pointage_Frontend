import { TestBed } from '@angular/core/testing';

import { StockV2BonPermissionsService } from './stock-v2-bon-permissions.service';
import { DroitsService } from './droits.service';
import { MoiService } from '../api/services/moi.service';
import { MoiDroitsDto } from '../api/models/moi-droits-dto';
import { BonSortie } from '../models/stock-v2-bon-sortie.model';
import { StatutBon } from '../models/stock-v2-workflow.model';

describe('StockV2BonPermissionsService', () => {
  let service: StockV2BonPermissionsService;
  let droits: DroitsService;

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

  /**
   * Lot 1 / 1g : plus de rôle. Chaque ancien rôle est remplacé par les niveaux qui lui
   * correspondent, posés dans le vrai `DroitsService` (comme après `GET /api/moi/droits`).
   */
  const PROFILS: Record<string, MoiDroitsDto['droits']> = {
    // Ancien SUPERADMIN : décide sur les bons d'entrée et de sortie.
    VALIDEUR: { 'stock.bonsSortie': 'TOUT', 'stock.bonsEntree': 'TOUT' },
    // Ancien CONTROLEUR_STOCK : agit sur les bons de tous les auteurs, sans les valider.
    CONTROLEUR: { 'stock.workflowValidation': 'VALIDATION', 'stock.bonsSortie': 'SAISIE' },
    // Ancien MAGASINIER : saisit ses propres bons.
    SAISIE: { 'stock.bonsSortie': 'SAISIE' },
  };

  const connecte = (profil: keyof typeof PROFILS | MoiDroitsDto['droits'], email: string | null) => {
    droits.droits$.next({
      compte: { email: email ?? undefined },
      droits: typeof profil === 'string' ? PROFILS[profil] : profil,
    });
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: MoiService, useValue: { droits: jest.fn() } }],
    });
    droits = TestBed.inject(DroitsService);
    service = TestBed.inject(StockV2BonPermissionsService);
  });

  describe('valideur (TOUT sur les bons, ancien SUPERADMIN)', () => {
    beforeEach(() => connecte('VALIDEUR', 'boss@cleanic.sn'));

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

  describe('contrôleur (VALIDATION sur stock.workflowValidation, ancien CONTROLEUR_STOCK)', () => {
    beforeEach(() => connecte('CONTROLEUR', 'ctrl@cleanic.sn'));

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

  describe('saisie seule (ancien MAGASINIER)', () => {
    beforeEach(() => connecte('SAISIE', 'agent@cleanic.sn'));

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

  describe('niveaux par sous-rubrique', () => {
    it('valide les entrées sans valider les sorties', () => {
      connecte({ 'stock.bonsEntree': 'VALIDATION' }, 'recep@cleanic.sn');
      expect(service.peutValider('ENTREE')).toBe(true);
      expect(service.peutValider('SORTIE')).toBe(false);
      expect(service.peutValider()).toBe(false);
    });

    it('VALIDATION ne suffit pas pour annuler : TOUT est exigé', () => {
      connecte({ 'stock.bonsSortie': 'VALIDATION', 'stock.bonsEntree': 'VALIDATION' }, 'v@cleanic.sn');
      expect(service.peutValider()).toBe(true);
      expect(service.peutAnnuler(bon('agent@cleanic.sn', 'EFFECTIF'))).toBe(false);
      expect(service.peutAnnuler(bon('agent@cleanic.sn', 'EFFECTIF'), 'stock.bonsEntree')).toBe(false);
    });

    it('annule selon la sous-rubrique demandée (écrans d’entrée)', () => {
      connecte({ 'stock.bonsEntree': 'TOUT' }, 'v@cleanic.sn');
      expect(service.peutAnnuler(bon('agent@cleanic.sn', 'EFFECTIF'), 'stock.bonsEntree')).toBe(true);
      expect(service.peutAnnuler(bon('agent@cleanic.sn', 'EFFECTIF'))).toBe(false);
    });

    it('hors session (droits non chargés), rien n’est accordé sauf le repli de propriété', () => {
      droits.vider();
      expect(service.peutSoumettre()).toBe(false);
      expect(service.peutValider()).toBe(false);
      expect(service.estProprietaire(bon('agent@cleanic.sn'))).toBe(false);
    });
  });

  describe('repli transitoire — creeParEmail absent', () => {
    it('propriété acquise pour ne pas verrouiller avant livraison backend', () => {
      connecte('SAISIE', 'agent@cleanic.sn');
      const b = bon(undefined);
      expect(service.estProprietaire(b)).toBe(true);
      expect(service.peutModifier(b)).toBe(true);
    });

    it('la propriété acquise ouvre aussi la soumission et la reprise', () => {
      // Contrepartie assumée du repli : à retirer en même temps que lui.
      connecte('SAISIE', 'agent@cleanic.sn');
      expect(service.peutSoumettreBon(bon(undefined))).toBe(true);
      expect(service.peutReprendre(bon(undefined, 'REFUSE'))).toBe(true);
    });

    it('mais les restrictions purement par rôle restent actives', () => {
      connecte('SAISIE', 'agent@cleanic.sn');
      expect(service.peutSoumettre()).toBe(false);
      expect(service.peutValider()).toBe(false);
    });
  });
});
