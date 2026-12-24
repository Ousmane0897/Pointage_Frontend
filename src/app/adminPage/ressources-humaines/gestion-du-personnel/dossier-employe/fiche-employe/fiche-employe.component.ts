import { ChampMasqueComponent } from '../../../../../shared/champ-masque/champ-masque.component';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { takeUntil, catchError, finalize } from 'rxjs/operators';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

import { DossierEmployeService } from '../../../../../services/dossier-employe.service';
import { ContratService } from '../../../../../services/contrat.service';
import { DocumentEmployeService } from '../../../../../services/document-employe.service';
import { CongeService } from '../../../../../services/conge.service';
import { AbsenceService } from '../../../../../services/absence.service';
import { ParametresCongesService } from '../../../../../services/parametres-conges.service';
import {
  AffectationSite,
  DossierEmploye,
  EnfantEmploye,
  affectationAVenir,
  affectationsEnCours as calculerAffectationsEnCours,
  affectationsTerminees as calculerAffectationsTerminees,
  ageAu,
  aujourdHuiIso,
  libelleJoursTravail,
  libelleRythmeAffectation,
  splitSites,
} from '../../../../../models/dossier-employe.model';
import { ParametresConges } from '../../../../../models/parametres-conges.model';
import { PiecesJointesComponent } from '../../../../../shared/pieces-jointes/pieces-jointes.component';
import {
  estImage,
  estPdf,
  messageErreurFichier,
  telechargerBlob,
} from '../../../../../shared/pieces-jointes/fichiers.util';
import { Contrat, AlerteContrat } from '../../../../../models/contrat.model';
import { DocumentEmploye } from '../../../../../models/document-employe.model';
import { DemandeConge, SoldeConge } from '../../../../../models/conge.model';
import { Absence } from '../../../../../models/absence.model';
import { PageResponse } from '../../../../../models/pageResponse.model';
import { LIBELLES_TYPE_CONGE } from '../../../../../constants/conges.constants';
import { ConfirmDialogComponent } from '../../../../confirm-dialog/confirm-dialog.component';
import { BadgeStatutCongeComponent }
  from '../../../../ressources-humaines/temps-et-presences/calendrier-conges/shared/badge-statut-conge.component';
import { DetailAcquisCongeComponent }
  from '../../../../ressources-humaines/temps-et-presences/calendrier-conges/shared/detail-acquis-conge.component';
import { NoteBaremeCongesComponent }
  from '../../../../ressources-humaines/temps-et-presences/calendrier-conges/shared/note-bareme-conges.component';

export type ActiveTab = 'infos' | 'affectations' | 'contrats' | 'documents' | 'conges';

/** Onglets acceptés dans `?tab=` — un onglet absent d'ici serait ignoré au retour. */
const ONGLETS: readonly ActiveTab[] = ['infos', 'affectations', 'contrats', 'documents', 'conges'];

/** Plafond de déclarations remontées dans l'onglet — au-delà, on renvoie vers l'écran dédié. */
const MAX_DECLARATIONS = 100;

@Component({
  selector: 'app-fiche-employe',
  standalone: true,
  imports: [ChampMasqueComponent, 
    CommonModule,
    RouterModule,
    LucideAngularModule,
    BadgeStatutCongeComponent,
    DetailAcquisCongeComponent,
    NoteBaremeCongesComponent,
    PiecesJointesComponent,
  ],
  templateUrl: './fiche-employe.component.html',
  styleUrl: './fiche-employe.component.scss',
})
export class FicheEmployeComponent implements OnInit, OnDestroy {

  // ─── Données ──────────────────────────────────────────────────────────────
  employe: DossierEmploye | null = null;
  contrats: Contrat[] = [];
  documents: DocumentEmploye[] = [];

  /** Alertes d'échéance de contrat, filtrées sur cet employé. */
  alertesContrats: AlerteContrat[] = [];
  alertesDismissed = false;

  /** Enfants prêts à l'affichage — matérialisés, cf. `construireEnfantsAffichage()`. */
  enfantsAffichage: { prenom: string; dateNaissance: string; age: number | null }[] = [];

  // ─── Onglet Affectations ──────────────────────────────────────────────────
  // Matérialisées au chargement de l'employé — jamais recalculées par un getter
  // appelé depuis le template, qui les retrierait à chaque cycle de détection.
  /** Sites où l'agent est actuellement en poste (ou le sera), du plus récent au plus ancien. */
  affectationsEnCours: AffectationSite[] = [];
  /** Sites que l'agent a quittés — l'historique proprement dit. */
  affectationsTerminees: AffectationSite[] = [];
  /**
   * Dossier antérieur au rattachement des horaires/périodes au site : on ne dispose
   * que des noms de sites, éclatés depuis la chaîne legacy `siteAffecte`. On n'invente
   * ni date d'entrée ni horaire.
   */
  sitesLegacy: string[] = [];

  // ─── Onglet Congés (chargé à la demande, cf. setActiveTab) ────────────────
  soldeConge: SoldeConge | null = null;
  demandesConge: DemandeConge[] = [];
  declarations: Absence[] = [];
  congesLoading = false;
  congesCharges = false;
  /** Message affiché *dans l'onglet* — un 403 de périmètre n'est pas une panne. */
  congesMessage = '';

  /** Barème des droits, pour la note explicative de l'onglet Congés. */
  bareme: ParametresConges | null = null;

  readonly LIBELLES_TYPE_CONGE = LIBELLES_TYPE_CONGE;
  /** Semaine ouvrée d'une affectation — propre au site, rendue par ligne. */
  readonly libelleJoursTravail = libelleJoursTravail;
  /** Semaine ouvrée + jour de repos, en un seul libellé. */
  readonly libelleRythmeAffectation = libelleRythmeAffectation;

  // ─── Photo (ObjectURL local, le endpoint est protégé par JWT) ────────────
  photoBlobUrl: string | null = null;

  // ─── États UI ─────────────────────────────────────────────────────────────
  loading = false;
  contratsLoading = false;
  errorMessage = '';
  activeTab: ActiveTab = 'infos';

  // ─── Identifiant de l'employé ─────────────────────────────────────────────
  private employeId = '';

  /** Aperçu d'un document RH (lot 1 / 1i) : contenu lu avec le jeton, URL locale libérée à la fermeture. */
  apercuDocument: { doc: DocumentEmploye; url: string; sure: SafeResourceUrl; image: boolean } | null = null;

  // ─── Cycle de vie ─────────────────────────────────────────────────────────
  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dossierEmployeService: DossierEmployeService,
    private contratService: ContratService,
    private documentEmployeService: DocumentEmployeService,
    private congeService: CongeService,
    private absenceService: AbsenceService,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private parametresConges: ParametresCongesService,
    private sanitizer: DomSanitizer,
  ) {}

  ngOnInit(): void {
    // Onglet actif restauré au retour du formulaire de contrat (?tab=contrats)
    this.route.queryParamMap
      .pipe(takeUntil(this.destroy$))
      .subscribe(qp => {
        const tab = qp.get('tab') as ActiveTab | null;
        if (tab && ONGLETS.includes(tab)) {
          this.setActiveTab(tab);
        }
      });

    this.route.params
      .pipe(takeUntil(this.destroy$))
      .subscribe(params => {
        this.employeId = params['id'] ?? '';
        if (this.employeId) {
          this.chargerDonnees();
          // `queryParamMap` a émis avant que l'id soit résolu : si on revient du détail
          // d'une demande (?tab=conges), c'est ici que le chargement peut enfin partir.
          if (this.activeTab === 'conges' && !this.congesCharges) {
            this.chargerConges();
          }
        } else {
          this.errorMessage = "Identifiant de l'employé manquant.";
        }
      });
  }

  // ─── Chargement des données ───────────────────────────────────────────────
  private chargerDonnees(): void {
    this.loading = true;
    this.errorMessage = '';

    forkJoin({
      employe: this.dossierEmployeService.getEmployeById(this.employeId).pipe(
        catchError(err => {
          this.handleError(err);
          return of(null);
        }),
      ),
      contrats: this.contratService.getContratsByEmploye(this.employeId).pipe(
        catchError(() => of([])),
      ),
      documents: this.documentEmployeService.getDocumentsByEmploye(this.employeId).pipe(
        catchError(() => of([])),
      ),
      // Un 403 sur les alertes ne doit pas empêcher l'affichage de la fiche.
      alertes: this.contratService.getAlertes().pipe(
        catchError(() => of([] as AlerteContrat[])),
      ),
    })
      .pipe(
        finalize(() => (this.loading = false)),
        takeUntil(this.destroy$),
      )
      .subscribe(({ employe, contrats, documents, alertes }) => {
        this.employe = employe;
        this.contrats = contrats;
        this.documents = documents;
        this.alertesContrats = alertes.filter(a => a.employeId === this.employeId);
        this.construireEnfantsAffichage();
        this.repartirAffectations();
        this.chargerPhoto();
      });
  }

  /**
   * Enfants prêts à l'affichage (date formatée + âge).
   *
   * ⚠ **Matérialisé ici, jamais exposé par un getter** appelé depuis le template : un
   * getter recalculerait la liste à chaque cycle de détection de changement.
   */
  private construireEnfantsAffichage(): void {
    // `aujourdHuiIso` vient du modèle : la date du jour y est construite en local
    // (`toISOString()` décalerait d'un jour) et n'a pas à être recopiée ici.
    const aujourdhui = aujourdHuiIso();
    this.enfantsAffichage = (this.employe?.enfants ?? []).map((e: EnfantEmploye) => ({
      prenom: e.prenom,
      dateNaissance: this.formaterDateIso(e.dateNaissance),
      age: ageAu(e.dateNaissance, aujourdhui),
    }));
  }

  /** `yyyy-MM-dd` → `dd/MM/yyyy`, sans passer par `Date` (aucun risque de décalage). */
  private formaterDateIso(iso: string | null | undefined): string {
    if (!iso) return '—';
    const [a, m, j] = iso.slice(0, 10).split('-');
    return `${j}/${m}/${a}`;
  }

  /**
   * Range les affectations du dossier en « en cours » / « terminées ».
   *
   * Aucun appel HTTP : `affectations` arrive déjà avec le dossier — contrairement à
   * l'onglet Congés, il n'y a donc ni chargement paresseux ni 403 de périmètre ici.
   */
  private repartirAffectations(): void {
    this.affectationsEnCours = calculerAffectationsEnCours(this.employe);
    this.affectationsTerminees = calculerAffectationsTerminees(this.employe);
    this.sitesLegacy = this.employe?.affectations?.length
      ? []
      : splitSites(this.employe?.siteAffecte);
  }

  /** True si l'agent n'a pas encore pris son poste sur ce site. */
  estAVenir(a: AffectationSite): boolean {
    return affectationAVenir(a);
  }

  /** Tranche horaire d'une affectation, ou « — » si aucune n'est renseignée. */
  horaireAffectation(a: AffectationSite): string {
    if (!a.horaireDebut && !a.horaireFin) return '—';
    return `${a.horaireDebut ?? '—'} - ${a.horaireFin ?? '—'}`;
  }

  /** Bascule sur l'onglet Affectations depuis la carte « Poste & Affectation ». */
  navigateToAffectations(): void {
    this.activeTab = 'affectations';
  }

  /**
   * Recharge uniquement les contrats et leurs alertes (après suppression).
   * On évite `chargerDonnees()` qui relancerait aussi le blob de la photo.
   */
  private rechargerContrats(): void {
    this.contratsLoading = true;

    forkJoin({
      contrats: this.contratService.getContratsByEmploye(this.employeId).pipe(
        catchError(() => of([] as Contrat[])),
      ),
      alertes: this.contratService.getAlertes().pipe(
        catchError(() => of([] as AlerteContrat[])),
      ),
    })
      .pipe(
        finalize(() => (this.contratsLoading = false)),
        takeUntil(this.destroy$),
      )
      .subscribe(({ contrats, alertes }) => {
        this.contrats = contrats;
        this.alertesContrats = alertes.filter(a => a.employeId === this.employeId);
      });
  }

  // ─── Chargement de la photo (endpoint protégé par JWT) ───────────────────
  private chargerPhoto(): void {
    this.revoquerPhotoBlobUrl();
    if (!this.employe?.id || !this.employe.photoUrl) return;

    this.dossierEmployeService
      .getPhotoBlob(this.employe.id)
      .pipe(
        catchError(() => of(null)),
        takeUntil(this.destroy$),
      )
      .subscribe(blob => {
        if (blob) {
          this.photoBlobUrl = URL.createObjectURL(blob);
        }
      });
  }

  private revoquerPhotoBlobUrl(): void {
    if (this.photoBlobUrl) {
      URL.revokeObjectURL(this.photoBlobUrl);
      this.photoBlobUrl = null;
    }
  }

  // ─── Navigation par onglets ───────────────────────────────────────────────
  setActiveTab(tab: ActiveTab): void {
    this.activeTab = tab;
    if (tab === 'conges' && !this.congesCharges) {
      this.chargerConges();
    }
  }

  /**
   * Congés de l'employé — chargés **à la première ouverture de l'onglet**, délibérément
   * hors du `forkJoin` de `chargerDonnees()`.
   *
   * Deux raisons : ne pas ajouter trois requêtes à chaque ouverture de fiche pour un onglet
   * rarement consulté, et surtout ne pas déclencher le 403 de périmètre chez un utilisateur
   * qui n'ouvrira jamais l'onglet (le serveur ne laisse voir que soi-même et ses
   * subordonnés directs, hors RH / SUPERADMIN).
   */
  private chargerConges(): void {
    if (!this.employeId) return;   // l'id n'est pas encore résolu, cf. ngOnInit
    this.congesLoading = true;
    this.congesMessage = '';
    let refuse = false;
    let erreur = false;

    /** Un 403 est un cas nominal ici ; toute autre erreur reste une anomalie. */
    const noter = (err: { status?: number } | null): void => {
      if (err?.status === 403) refuse = true;
      else erreur = true;
    };

    forkJoin({
      solde: this.congeService.getSoldeEmploye(this.employeId).pipe(
        catchError(err => { noter(err); return of(null as SoldeConge | null); }),
      ),
      demandes: this.congeService.demandesParEmploye(this.employeId).pipe(
        catchError(err => { noter(err); return of([] as DemandeConge[]); }),
      ),
      declarations: this.absenceService
        .lister(0, MAX_DECLARATIONS, { employeId: this.employeId })
        .pipe(catchError(err => {
          noter(err);
          return of({ content: [], totalElements: 0 } as PageResponse<Absence>);
        })),
      // Barème caché pour la session, et infaillible (repli sur le barème légal) :
      // il ne participe donc ni au 403 de périmètre, ni au drapeau d'erreur.
      bareme: this.parametresConges.getParametres(),
    })
      .pipe(
        finalize(() => {
          this.congesLoading = false;
          this.congesCharges = true;
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(({ solde, demandes, declarations, bareme }) => {
        this.soldeConge = solde;
        this.demandesConge = demandes;
        this.declarations = declarations.content;
        this.bareme = bareme;

        // Message dans l'onglet, jamais de toast : la fiche reste utilisable et
        // l'utilisateur n'a rien fait de mal en ouvrant l'onglet.
        if (refuse) {
          this.congesMessage = "Vous n'êtes pas autorisé à consulter les congés de cet employé.";
        } else if (erreur) {
          this.congesMessage = 'Les congés de cet employé n’ont pas pu être chargés.';
        }
      });
  }

  /**
   * Libellé d'un type de déclaration.
   *
   * ⚠ Duplique la map inline de `liste-absences` : il n'existe pas de constante partagée
   * pour `TypeAbsence`, et le modèle front est de toute façon désynchronisé de l'enum
   * serveur (bug documenté dans CLAUDE.md, à traiter dans un lot dédié). On ne centralise
   * donc pas ici ce qui devra être refait à ce moment-là.
   */
  libelleTypeAbsence(absence: Absence): string {
    const libelles: Record<string, string> = {
      CONGE_PAYE: 'Congé payé',
      ANNUEL: 'Annuel',
      SANS_SOLDE: 'Sans solde',
      AUTRE: 'Autre',
    };
    const base = libelles[absence.type] ?? absence.type;
    return absence.type === 'AUTRE' && absence.typeAutrePrecision
      ? `${base} (${absence.typeAutrePrecision})`
      : base;
  }

  /** Ouvre le détail d'une demande, avec le retour balisé vers cet onglet. */
  ouvrirDemandeConge(demande: DemandeConge): void {
    if (!demande.id) return;
    this.router.navigate(['/admin/rh/temps-et-presences/conges/demandes', demande.id], {
      queryParams: {
        returnUrl: `/admin/rh/gestion-du-personnel/dossier-employe/fiche/${this.employeId}`,
        tab: 'conges',
      },
    });
  }

  // ─── Navigation ───────────────────────────────────────────────────────────
  navigateToModification(): void {
    this.router.navigate(['/admin/rh/gestion-du-personnel/dossier-employe/modifier', this.employeId]);
  }

  navigateToContrats(): void {
    this.activeTab = 'contrats';
  }

  // ─── Contrats : navigation vers les écrans dédiés ────────────────────────
  /** URL de retour passée aux écrans contrat pour revenir ici, onglet Contrats. */
  private get returnUrl(): string {
    return `/admin/rh/gestion-du-personnel/dossier-employe/fiche/${this.employeId}?tab=contrats`;
  }

  navigateToNouveauContrat(): void {
    this.router.navigate(
      ['/admin/rh/gestion-du-personnel/contrats/nouveau', this.employeId],
      { queryParams: { returnUrl: this.returnUrl } },
    );
  }

  navigateToModificationContrat(contratId: string): void {
    this.router.navigate(
      ['/admin/rh/gestion-du-personnel/contrats', contratId, 'modifier'],
      { queryParams: { returnUrl: this.returnUrl } },
    );
  }

  navigateToAvenants(contratId: string): void {
    this.router.navigate(
      ['/admin/rh/gestion-du-personnel/contrats', contratId, 'avenants'],
      { queryParams: { returnUrl: this.returnUrl } },
    );
  }

  // ─── Contrats : suppression ───────────────────────────────────────────────
  supprimerContrat(contrat: Contrat): void {
    const nomComplet = `${this.employe?.prenom ?? ''} ${this.employe?.nom ?? ''}`.trim();
    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: '420px',
      data: {
        message: `Êtes-vous sûr de vouloir supprimer le contrat ${contrat.typeContrat} de ${nomComplet} ? Cette action est irréversible.`,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntil(this.destroy$))
      .subscribe(confirmed => {
        if (!confirmed) return;
        this.contratService
          .supprimerContrat(contrat.id!)
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: () => {
              this.toastr.success('Contrat supprimé avec succès.', 'Succès');
              this.rechargerContrats();
            },
            error: err => {
              console.error('Erreur suppression contrat :', err);
              this.toastr.error('Erreur lors de la suppression du contrat.', 'Erreur');
            },
          });
      });
  }

  // ─── Contrats : téléchargement du fichier (endpoint protégé par JWT) ─────
  telechargerFichierContrat(contrat: Contrat): void {
    if (!contrat.id) return;

    this.contratService
      .telechargerContrat(contrat.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: blob => {
          const url = URL.createObjectURL(blob);
          const lien = document.createElement('a');
          lien.href = url;
          lien.download = contrat.fichierContratNom ?? 'contrat';
          lien.click();
          URL.revokeObjectURL(url);
        },
        error: err => {
          console.error('Erreur téléchargement contrat :', err);
          this.toastr.error('Impossible de télécharger le fichier du contrat.', 'Erreur');
        },
      });
  }

  goBack(): void {
    this.router.navigate(['/admin/rh/gestion-du-personnel/dossier-employe']);
  }

  // ─── Utilitaires ──────────────────────────────────────────────────────────
  getInitiales(): string {
    if (!this.employe) return '';
    const p = this.employe.prenom?.charAt(0) ?? '';
    const n = this.employe.nom?.charAt(0) ?? '';
    return (p + n).toUpperCase();
  }

  getLibelleStatut(statut: string): string {
    switch (statut) {
      case 'ACTIF':            return 'Actif';
      case 'EN_PERIODE_ESSAI': return "Période d'essai";
      case 'SUSPENDU':         return 'Suspendu';
      case 'SORTI':            return 'Sorti';
      default:                 return statut;
    }
  }

  getLibelleStatutContrat(statut: string): string {
    switch (statut) {
      case 'ACTIF':      return 'Actif';
      case 'EXPIRE':     return 'Expiré';
      case 'RENOUVELE':  return 'Renouvelé';
      case 'RESILIE':    return 'Résilié';
      default:           return statut;
    }
  }

  getTypeContratBadgeClasses(type: string): string {
    const map: Record<string, string> = {
      CDI:        'bg-blue-100 text-blue-700 border border-blue-200',
      CDD:        'bg-amber-100 text-amber-700 border border-amber-200',
      STAGE:      'bg-purple-100 text-purple-700 border border-purple-200',
      PRESTATION: 'bg-teal-100 text-teal-700 border border-teal-200',
    };
    return map[type] ?? 'bg-gray-100 text-gray-600 border border-gray-200';
  }

  getAlerteBadgeColor(joursRestants: number): string {
    if (joursRestants <= 7)  return 'text-red-700';
    if (joursRestants <= 30) return 'text-amber-700';
    return 'text-yellow-700';
  }

  dismissAlertes(): void {
    this.alertesDismissed = true;
  }

  getLibelleStatutDocument(statut: string): string {
    switch (statut) {
      case 'VALIDE':     return 'Validé';
      case 'EN_ATTENTE': return 'En attente';
      case 'REFUSE':     return 'Refusé';
      case 'EXPIRE':     return 'Expiré';
      default:           return statut;
    }
  }

  getLibelleCategorie(categorie: string): string {
    switch (categorie) {
      case 'CNI':         return "Carte d'identité";
      case 'DIPLOME':     return 'Diplôme';
      case 'CERTIFICAT':  return 'Certificat';
      case 'ATTESTATION': return 'Attestation';
      case 'CONTRAT':     return 'Contrat';
      case 'AUTRE':       return 'Autre';
      default:            return categorie;
    }
  }

  getGenreLibelle(genre: string): string {
    return genre === 'HOMME' ? 'Homme' : 'Femme';
  }

  trackById(_: number, item: { id?: string }): string {
    return item.id ?? '';
  }

  // ─── Gestion des erreurs HTTP ─────────────────────────────────────────────
  private handleError(err: { status?: number }): void {
    console.error('Erreur chargement fiche employé :', err);
    if (err.status === 0) {
      this.errorMessage = 'Impossible de contacter le serveur. Vérifiez votre connexion.';
    } else if (err.status === 401) {
      this.errorMessage = 'Non autorisé. Veuillez vous reconnecter.';
    } else if (err.status === 403) {
      this.errorMessage = "Accès refusé. Vous n'avez pas les droits nécessaires.";
    } else if (err.status === 404) {
      this.errorMessage = 'Dossier employé introuvable.';
    } else if (err.status === 500) {
      this.errorMessage = 'Erreur interne du serveur. Veuillez réessayer plus tard.';
    } else {
      this.errorMessage = `Erreur inattendue (${err.status}).`;
    }
  }

  // ─── Nettoyage ────────────────────────────────────────────────────────────
  // ─── Documents RH (lot 1 / 1i) : lecture avec le jeton, jamais par un lien direct ───────────

  telechargerDocument(doc: DocumentEmploye): void {
    if (!doc.id) return;
    this.documentEmployeService.telechargerDocument(doc.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => telechargerBlob(blob, doc.nom || 'document'),
      error: err => this.toastr.error(messageErreurFichier(err, 'Téléchargement impossible.')),
    });
  }

  /** Aperçu dans l'onglet (image ou PDF) ; un autre type se télécharge. */
  ouvrirApercuDocument(doc: DocumentEmploye): void {
    if (!doc.id) return;
    this.documentEmployeService.telechargerDocument(doc.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => {
        const type = blob.type || doc.typeMime || '';
        if (!estImage(type) && !estPdf(type)) {
          telechargerBlob(blob, doc.nom || 'document');
          return;
        }
        this.fermerApercuDocument();
        const url = URL.createObjectURL(blob);
        this.apercuDocument = { doc, url, sure: this.sanitizer.bypassSecurityTrustResourceUrl(url), image: estImage(type) };
      },
      error: err => this.toastr.error(messageErreurFichier(err, 'Aperçu impossible.')),
    });
  }

  fermerApercuDocument(): void {
    if (this.apercuDocument) URL.revokeObjectURL(this.apercuDocument.url);
    this.apercuDocument = null;
  }

  ngOnDestroy(): void {
    this.fermerApercuDocument();
    this.revoquerPhotoBlobUrl();
    this.destroy$.next();
    this.destroy$.complete();
  }
}
