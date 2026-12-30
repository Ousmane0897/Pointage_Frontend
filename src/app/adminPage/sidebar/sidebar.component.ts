import { CommonModule, NgClass, NgIf } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { LoginService } from '../../services/login.service';
import { DroitsService } from '../../services/droits.service';
import { CLES_FICHIERS_A_VERIFIER } from '../../shared/pieces-jointes/fichiers.util';
import { LucideAngularModule } from 'lucide-angular';
import { CongeService } from '../../services/conge.service';
import { catchError, of } from 'rxjs';

@Component({
  selector: 'app-sidebar',
  imports: [
    RouterModule,
    NgClass,
    CommonModule,
    NgIf,
    LucideAngularModule
  ],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss'
})
export class SidebarComponent implements OnInit {

  isOpen = true;

  openDropdownRessourcesHumaines: string | null = null;
  openDropdownGestionPersonnel: string | null = null;
  openDropdownTempsPresences: string | null = null;
  openDropdownPaie: string | null = null;
  openDropdownDeveloppementRh: string | null = null;
  openDropdownExploitationV2: string | null = null;
  openDropdownIndustrie: string | null = null;
  openDropdownProductionChimie: string | null = null;
  openDropdownTerrain: string | null = null;
  openDropdownStockV2: string | null = null;
  openDropdownStock: string | null = null;

  /** Demandes de congé en attente de l'action de l'utilisateur (pastille du menu). */
  nbCongesAValider = 0;

  private readonly RACINE_CONGES = '/admin/rh/temps-et-presences/conges';
  private readonly RACINE_ABSENCES = '/admin/rh/temps-et-presences/absences';

  private readonly RACINE_BONS_ENTREE = '/admin/stock-v2/controle-mouvements/bons-entree';
  private readonly RACINE_BONS_SORTIE = '/admin/stock-v2/controle-mouvements/bons-sortie';

  constructor(private router: Router,
    private loginService: LoginService,
    private droits: DroitsService,
    private congeService: CongeService
  ) { }

  ngOnInit(): void {
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
    this.chargerCompteurConges();
  }

  /**
   * Pastille « Validation congés ». Un seul appel, uniquement pour les profils
   * habilités ; l'échec est silencieux (le menu reste utilisable sans compteur).
   */
  private chargerCompteurConges(): void {
    if (!this.accessCongesValidation()) return;
    this.congeService.compterAValider()
      .pipe(catchError(() => of({ total: 0, parNiveau: {} as Record<string, number> })))
      .subscribe(c => (this.nbCongesAValider = c.total ?? 0));
  }

  handleResize() {
    const width = window.innerWidth;
    if (width >= 768 && width < 1024) {
      this.isOpen = false;
    }
    if (width >= 1024) {
      this.isOpen = true;
    }
  }

  // ─── Droits (lot 1 / 1g) : niveau LECTURE au moins, lu dans GET /api/moi/droits ─────────
  // Une sous-rubrique à « aucun » disparaît du menu (CDC §13.1). Le serveur reste seul juge.

  /**
   * Accès à une fonctionnalité RH. `congesParametres` (barème daté) et `joursFeries` n'ont pas
   * de sous-rubrique propre : barème = `rh.conges` ou `parametres.seuils`, fériés = un droit RH.
   */
  accessRh(feature: string): boolean {
    switch (feature) {
      case 'congesParametres':
        return this.droits.peutUnParmi(['rh.conges', 'parametres.seuils']);
      case 'joursFeries':
        return this.droits.peut('rh.*');
      default:
        return this.droits.peut('rh.' + feature);
    }
  }

  /** Accès au sous-module 6.1 Gestion du Personnel (au moins une fonctionnalité). */
  accessGestionPersonnel(): boolean {
    return this.droits.peutUnParmi(['rh.dossierEmploye', 'rh.contrats', 'rh.organigramme', 'rh.documents']);
  }

  /**
   * Accès au sous-module 6.2 Temps & Présences (au moins une fonctionnalité).
   * ⚠ `conges`, `absences` et `congesMesDemandes` n'y figurent pas : la rubrique « Congés » est
   * une entrée de premier niveau visible par tous.
   */
  accessTempsPresences(): boolean {
    return this.accessRh('pointageCentralise')
      || this.accessCongesValidation()
      || this.accessRh('congesParametres')
      || this.accessRh('heuresSupplementaires')
      || this.accessRh('recapitulatif')
      || this.accessRh('joursFeries');
  }

  /** File de validation des congés : sous-rubrique calculée par le serveur (`rh.congesValidation`). */
  accessCongesValidation(): boolean {
    return this.accessRh('congesValidation');
  }

  accessPaie(): boolean {
    return this.droits.peutUnParmi(['rh.grilleSalariale', 'rh.calculBulletin', 'rh.historiquePaies', 'rh.declarations']);
  }

  accessDeveloppementRh(): boolean {
    return this.droits.peutUnParmi(['rh.formations', 'rh.evaluations', 'rh.sanctions', 'rh.tableauBordRh']);
  }

  accessRessourcesHumaines(): boolean {
    return this.accessGestionPersonnel()
      || this.accessTempsPresences()
      || this.accessPaie()
      || this.accessDeveloppementRh();
  }

  accessIndustrie(): boolean {
    return this.accessProductionChimie();
  }

  accessProductionChimie(): boolean {
    return this.droits.peut('productionChimie.*');
  }

  accessTerrain(): boolean {
    return this.droits.peut('terrain.*');
  }

  /** 7.3 Stocks et approvisionnement. */
  accessStock(): boolean {
    return this.droits.peutUnParmi(['stock.catalogue', 'stock.inventaires', 'stock.synthese',
      'stock.approvisionnement', 'stock.tableauBord']);
  }

  /** 7.4 Contrôle des mouvements. */
  accessControleMouvements(): boolean {
    return this.droits.peutUnParmi(['stock.categorisation', 'stock.bonsEntree', 'stock.bonsSortie',
      'stock.workflowValidation', 'stock.historiqueDestinataire', 'stock.plafonds', 'stock.dotation',
      'stock.rapportsConso']);
  }

  /** 7.5 Analyse des consommations. */
  accessAnalyseConsommations(): boolean {
    return this.droits.peutUnParmi(['stock.analyseMensuelle', 'stock.chantiers', 'stock.dons',
      'stock.comparatif', 'stock.filtresCroises']);
  }

  /** 7.6 Valorisation financière. */
  accessValorisationFinanciere(): boolean {
    return this.droits.peutUnParmi(['stock.coutUnitaire', 'stock.coutMouvements', 'stock.valeurStock',
      'stock.coutSite', 'stock.coutChantier', 'stock.marges', 'stock.tableauBordFinancier']);
  }

  accessStockV2(): boolean {
    return this.accessStock()
      || this.accessControleMouvements()
      || this.accessAnalyseConsommations()
      || this.accessValorisationFinanciere();
  }

  /** Une sous-rubrique (`stock.catalogue`) ou un joker (`terrain.*`), en lecture au moins. */
  hasAccess(cle: string): boolean {
    return this.droits.peut(cle);
  }

  /** « Fichiers à vérifier » (lot 1 / 1i) : VALIDATION sur la sous-rubrique d'au moins un propriétaire. */
  accesFichiersAVerifier(): boolean {
    return this.droits.peutUnParmi(CLES_FICHIERS_A_VERIFIER, 'VALIDATION');
  }

  /** Sécurité et SMS (lot 1 / 1k) : mêmes droits que la route serveur `/api/parametres/securite/etat`. */
  accesSecurite(): boolean {
    return this.droits.peutUnParmi(['parametres.utilisateurs', 'parametres.supervision']);
  }

  toggleSidebar() {
    this.isOpen = !this.isOpen;
  }

  isActive(path: string): boolean { //isActive() prend un chemin en argument et ajoute des styles à ce chemin dans le template. Ex: isActive('/about') ajoute des styles au lien associé à '/about'
    return this.router.url === path;
  }

  /** Déconnexion : révocation du jeton de rafraîchissement côté serveur, retour à l'accueil. */
  logout() {
    this.loginService.deconnecter();
  }


  toggleDropdownRessourcesHumaines(menu: string) {
    this.openDropdownRessourcesHumaines = this.openDropdownRessourcesHumaines === menu ? null : menu;
  }

  toggleDropdownGestionPersonnel(menu: string) {
    this.openDropdownGestionPersonnel = this.openDropdownGestionPersonnel === menu ? null : menu;
  }

  toggleDropdownTempsPresences(menu: string) {
    this.openDropdownTempsPresences = this.openDropdownTempsPresences === menu ? null : menu;
  }

  toggleDropdownPaie(menu: string) {
    this.openDropdownPaie = this.openDropdownPaie === menu ? null : menu;
  }

  toggleDropdownDeveloppementRh(menu: string) {
    this.openDropdownDeveloppementRh = this.openDropdownDeveloppementRh === menu ? null : menu;
  }

  toggleDropdownExploitationV2(menu: string) {
    this.openDropdownExploitationV2 = this.openDropdownExploitationV2 === menu ? null : menu;
  }

  toggleDropdownIndustrie(menu: string) {
    this.openDropdownIndustrie = this.openDropdownIndustrie === menu ? null : menu;
  }

  toggleDropdownProductionChimie(menu: string) {
    this.openDropdownProductionChimie = this.openDropdownProductionChimie === menu ? null : menu;
  }

  toggleDropdownTerrain(menu: string) {
    this.openDropdownTerrain = this.openDropdownTerrain === menu ? null : menu;
  }

  toggleDropdownStockV2(menu: string) {
    this.openDropdownStockV2 = this.openDropdownStockV2 === menu ? null : menu;
  }

  toggleDropdownStock(menu: string) {
    this.openDropdownStock = this.openDropdownStock === menu ? null : menu;
  }


  // Permet également d'appliquer des styles aux liens parents lorsque l'un de leurs sous-liens est actif.
  isActivePrefix(prefix: string): boolean {
    return this.router.url.startsWith(prefix);
  }

  /**
   * Rubrique « Congés » — onglets Calendrier (`/conges`), Déclarations (`/absences`)
   * et Mes demandes (`/conges/mes-demandes`).
   *
   * ⚠ Un simple `isActivePrefix('/conges')` capterait aussi `/conges/validation`, qui
   * reste une entrée de menu distincte. On énumère donc les routes de la rubrique, plus
   * les sous-routes sans entrée propre : le formulaire (`/conges/demande`) et la fiche
   * (`/conges/demandes/:id`, ciblée par les liens des e-mails) — le préfixe
   * `/conges/demande` couvre volontairement les deux.
   */
  estRubriqueConges(): boolean {
    const url = this.router.url.split(/[?#]/)[0];
    return url === this.RACINE_CONGES
      || url.startsWith(this.RACINE_ABSENCES)
      || url.startsWith(`${this.RACINE_CONGES}/mes-demandes`)
      || url.startsWith(`${this.RACINE_CONGES}/demande`);
  }

  /**
   * Onglet d'atterrissage de la rubrique, selon les droits : le calendrier, à défaut les
   * déclarations, à défaut l'auto-service — seul écran ouvert à tout compte connecté.
   */
  lienRubriqueConges(): string {
    if (this.accessRh('conges')) return this.RACINE_CONGES;
    if (this.accessRh('absences')) return this.RACINE_ABSENCES;
    return `${this.RACINE_CONGES}/mes-demandes`;
  }

  /**
   * Rubrique « Bons » — onglets Entrée et Sortie, deux préfixes de routes sœurs.
   *
   * Un simple `startsWith` suffit ici, contrairement à `estRubriqueConges()` : aucune autre
   * entrée de menu ne vit sous ces deux préfixes, les sous-routes (`/nouveau`, `/:id`,
   * `/:id/modifier`) appartiennent donc toutes à la rubrique.
   */
  estRubriqueBons(): boolean {
    const url = this.router.url.split(/[?#]/)[0];
    return url.startsWith(this.RACINE_BONS_ENTREE) || url.startsWith(this.RACINE_BONS_SORTIE);
  }

  /** Onglet d'atterrissage de la rubrique : les entrées, ou les sorties si c'est le seul droit. */
  lienRubriqueBons(): string {
    return this.hasAccess('stock.bonsEntree') ? this.RACINE_BONS_ENTREE : this.RACINE_BONS_SORTIE;
  }


}
