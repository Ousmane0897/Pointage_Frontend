import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { DroitsService } from '../services/droits.service';

/**
 * Garde d'affichage par module, posée sur les routes `admin/...` (lot 1 / 1g : droits lus dans
 * `GET /api/moi/droits` par {@link DroitsService}, niveau LECTURE au moins).
 *
 * ⚠ Confort d'affichage uniquement : la vraie protection est côté serveur
 * (`@PreAuthorize("@droits.peut(...)")`). Cette garde évite seulement qu'un compte ouvre par
 * l'URL un écran dont la barre latérale lui masque l'entrée — il y recevrait des 403.
 *
 * Mêmes clés que la barre latérale : une sous-rubrique (`stock.catalogue`) ou un joker
 * (`module.*` = au moins une sous-rubrique du module).
 */

/** Préfixe de route (sous /admin/) → drapeaux acceptés (l'un d'eux suffit). Le plus long préfixe l'emporte. */
export const DROITS_PAR_ROUTE: readonly [string, string[]][] = [
  // Paramètres et accès (1g, CDC §13.1) : une sous-rubrique `parametres.*` par écran.
  ['parametres/comptes', ['parametres.utilisateurs']],
  ['parametres/profils', ['parametres.profils']],
  ['parametres/rapprochement-comptes', ['parametres.utilisateurs']],
  ['parametres/journal-acces', ['parametres.journaux']],
  ['parametres/seuils-et-listes', ['parametres.seuils']],
  // Écran commun des fichiers à vérifier (1i) : le serveur ne montre que les fichiers lisibles.
  ['parametres/securite', ['parametres.utilisateurs', 'parametres.supervision']],
  ['parametres/fichiers-a-verifier', ['rh.*', 'stock.*', 'productionChimie.*', 'terrain.*']],
  ['parametres', ['parametres.*']],
  ['exploitation-v2/dashboard', ['dashboard']],

  // Commercial et Finances (lot 1 / 1f)
  ['commercial/clients', ['commercial.clients']],
  ['commercial/contrats', ['commercial.contrats']],
  ['finances/fournisseurs', ['finances.fournisseurs']],
  ['commercial/cas-a-trancher', ['commercial.clients']],
  ['finances/cas-a-trancher', ['finances.fournisseurs']],

  // RH — Gestion du personnel
  ['rh/gestion-du-personnel/dossier-employe', ['rh.dossierEmploye']],
  ['rh/gestion-du-personnel/affectations', ['rh.dossierEmploye']],
  ['rh/gestion-du-personnel/cas-a-trancher', ['rh.dossierEmploye']],
  ['rh/gestion-du-personnel/contrats', ['rh.contrats', 'rh.dossierEmploye']],
  ['rh/gestion-du-personnel/documents', ['rh.documents', 'rh.dossierEmploye']],
  ['rh/gestion-du-personnel/organigramme', ['rh.organigramme']],
  // RH — Temps & présences (la rubrique Congés reste en libre-service, sauf validation et barème)
  ['rh/temps-et-presences/pointage-centralise', ['rh.pointageCentralise']],
  ['rh/temps-et-presences/absences', ['rh.absences', 'rh.conges', 'rh.dossierEmploye']],
  ['rh/temps-et-presences/conges/validation', ['rh.congesValidation']],
  ['rh/temps-et-presences/conges/parametres', ['rh.conges', 'parametres.seuils']],
  ['rh/temps-et-presences/heures-supplementaires', ['rh.heuresSupplementaires']],
  ['rh/temps-et-presences/recapitulatif', ['rh.recapitulatif']],
  ['rh/temps-et-presences/jours-feries', ['rh.*']],
  // RH — Paie
  ['rh/paie/grille-salariale', ['rh.grilleSalariale']],
  ['rh/paie/calcul-bulletin', ['rh.calculBulletin']],
  ['rh/paie/historique', ['rh.historiquePaies', 'rh.calculBulletin']],
  ['rh/paie/bulletins-pdf', ['rh.historiquePaies', 'rh.calculBulletin']],
  ['rh/paie/declarations', ['rh.declarations']],
  // RH — Développement
  ['rh/developpement-rh/formations', ['rh.formations']],
  ['rh/developpement-rh/evaluations', ['rh.evaluations']],
  ['rh/developpement-rh/sanctions', ['rh.sanctions']],
  ['rh/developpement-rh/tableau-de-bord', ['rh.tableauBordRh']],

  // Production chimie
  ['exploitation-v2/production-chimie/tableau-bord', ['productionChimie.tableauBord']],
  ['exploitation-v2/production-chimie/matieres-premieres', ['productionChimie.matieresPremieres']],
  ['exploitation-v2/production-chimie/formulations', ['productionChimie.formulations']],
  ['exploitation-v2/production-chimie/ordres', ['productionChimie.ordresFabrication']],
  ['exploitation-v2/production-chimie/lots', ['productionChimie.lots']],
  ['exploitation-v2/production-chimie/controles', ['productionChimie.controleQualite']],
  ['exploitation-v2/production-chimie/conditionnement', ['productionChimie.conditionnement']],
  ['exploitation-v2/production-chimie', ['productionChimie.*']],

  // Terrain
  ['exploitation-v2/terrain/tableau-bord', ['terrain.tableauBord']],
  ['exploitation-v2/terrain/sites-clients', ['terrain.sitesClients']],
  ['exploitation-v2/terrain/planning', ['terrain.planning']],
  ['exploitation-v2/terrain/pointage', ['terrain.pointage']],
  ['exploitation-v2/terrain/alertes', ['terrain.alertes']],
  ['exploitation-v2/terrain/interventions', ['terrain.interventions']],
  ['exploitation-v2/terrain/controles', ['terrain.controleQualite']],
  ['exploitation-v2/terrain/materiel', ['terrain.materiel']],
  ['exploitation-v2/terrain/phytosanitaire', ['terrain.phytosanitaire']],
  ['exploitation-v2/terrain', ['terrain.*']],

  // Stock v2
  ['stock-v2/stocks-approvisionnement/tableau-bord', ['stock.tableauBord']],
  ['stock-v2/stocks-approvisionnement/produits', ['stock.catalogue']],
  ['stock-v2/stocks-approvisionnement/magasins', ['stock.catalogue']],
  ['stock-v2/stocks-approvisionnement/cas-a-trancher', ['stock.catalogue']],
  ['stock-v2/stocks-approvisionnement/inventaires', ['stock.inventaires']],
  ['stock-v2/stocks-approvisionnement/synthese', ['stock.synthese']],
  ['stock-v2/stocks-approvisionnement/approvisionnement', ['stock.approvisionnement']],
  ['stock-v2/controle-mouvements/workflow', ['stock.workflowValidation']],
  ['stock-v2/controle-mouvements/bons-entree', ['stock.bonsEntree', 'stock.workflowValidation']],
  ['stock-v2/controle-mouvements/bons-sortie', ['stock.bonsSortie', 'stock.workflowValidation']],
  ['stock-v2/controle-mouvements/plafonds', ['stock.plafonds']],
  ['stock-v2/controle-mouvements/dotation', ['stock.dotation']],
  ['stock-v2/controle-mouvements/historique-destinataire', ['stock.historiqueDestinataire']],
  ['stock-v2/controle-mouvements/rapports', ['stock.rapportsConso']],
  ['stock-v2/controle-mouvements/categorisation', ['stock.categorisation']],
  ['stock-v2/analyse-consommations/mensuel', ['stock.analyseMensuelle']],
  ['stock-v2/analyse-consommations/chantiers', ['stock.chantiers']],
  ['stock-v2/analyse-consommations/dons', ['stock.dons']],
  ['stock-v2/analyse-consommations/comparatif', ['stock.comparatif']],
  ['stock-v2/analyse-consommations/filtres-croises', ['stock.filtresCroises']],
  ['stock-v2/valorisation-financiere/tableau-bord', ['stock.tableauBordFinancier']],
  ['stock-v2/valorisation-financiere/cout-unitaire', ['stock.coutUnitaire']],
  ['stock-v2/valorisation-financiere/mouvements', ['stock.coutMouvements']],
  ['stock-v2/valorisation-financiere/valeur-stock', ['stock.valeurStock']],
  ['stock-v2/valorisation-financiere/cout-site', ['stock.coutSite']],
  ['stock-v2/valorisation-financiere/cout-chantier', ['stock.coutChantier']],
  ['stock-v2/valorisation-financiere/marges', ['stock.marges']],
  ['stock-v2', ['stock.*']],
];

/** Drapeaux exigés pour une URL (`/admin/...`), ou `null` si la route n'est pas gardée. */
export function droitsPourUrl(url: string): string[] | null {
  const chemin = url.split(/[?#]/)[0].replace(/^\/?admin\/?/, '');
  let meilleur: [string, string[]] | null = null;
  for (const entree of DROITS_PAR_ROUTE) {
    const prefixe = entree[0];
    if ((chemin === prefixe || chemin.startsWith(prefixe + '/'))
      && (!meilleur || prefixe.length > meilleur[0].length)) {
      meilleur = entree;
    }
  }
  return meilleur ? meilleur[1] : null;
}

export const moduleGuard: CanActivateChildFn = (_route, state) => {
  const droits = inject(DroitsService);
  const requis = droitsPourUrl(state.url);
  if (!requis || droits.peutUnParmi(requis)) {
    return true;
  }
  return inject(Router).createUrlTree(['/admin/page-par-defaut-apres-login']);
};
