import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormControl, FormGroup, FormArray, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, of, forkJoin } from 'rxjs';
import { catchError, takeUntil, debounceTime, switchMap, map } from 'rxjs/operators';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';

import { DossierEmployeService } from '../../../../../services/dossier-employe.service';
import {
  AffectationSite,
  DossierEmploye,
  EnfantEmploye,
  JourSemaine,
  OPTIONS_JOURS_TRAVAIL,
  OPTIONS_JOUR_REPOS,
  OPTIONS_JOUR_SEMAINE,
  SEPARATEUR_SITES,
  affectationTerminee,
  creneauxEnConflit,
  jourReposApplicable,
  joursSemaineExplicites,
  libelleRythmeAffectation,
  splitSites,
  TypePaiement,
} from '../../../../../models/dossier-employe.model';
import { DroitsService } from '../../../../../services/droits.service';
import { TerrainSiteClientService } from '../../../../../services/terrain-site-client.service';
import { EffectifSite } from '../../../../../models/terrain-site-client.model';
import { ReferentielsService } from '../../../../../api/services/referentiels.service';
import { IdentiteEmployeDto } from '../../../../../api/models/identite-employe-dto';
import { SelecteurAgentComponent } from '../../../../exploitation-v2/terrain/shared/selecteur-agent/selecteur-agent.component';
import { messageSiteComplet } from '../../../../../constants/terrain.constants';
import { DocumentEmployeService } from '../../../../../services/document-employe.service';
import { CategorieDocument } from '../../../../../models/document-employe.model';
import { ContratService } from '../../../../../services/contrat.service';
import { TypeContrat } from '../../../../../models/contrat.model';

/**
 * Valeur brute d'une ligne d'affectation telle que la rend `getRawValue()`.
 *
 * Le formulaire porte les jours travaillés en **sept cases à cocher** (`joursSemaineFlags`)
 * là où le modèle attend une liste d'indices : les deux formes ne coïncident donc pas, et le
 * payload convertit explicitement l'une en l'autre.
 */
type LigneAffectationRaw = AffectationSite & { joursSemaineFlags: boolean[] };

/**
 * Une ligne d'affectation désigne un site : par son identifiant (lot 1 / 1d), ou, pour une ligne
 * enregistrée avant 1d et pas encore rattachée, par son ancien libellé (accepté par le serveur).
 */
function siteRequisValidator(groupe: AbstractControl): ValidationErrors | null {
  const id = groupe.get('siteId')?.value;
  const libelle = (groupe.get('site')?.value ?? '').trim();
  return id || libelle ? null : { siteRequis: true };
}

/**
 * Cases cochées → indices `getDay()`. L'index du tableau **est** la valeur métier (0 =
 * dimanche), aucune table de conversion n'intervient.
 *
 * Fonction libre plutôt que méthode : elle est appelée sur un `AbstractControl` (récapitulatif)
 * comme sur une valeur brute (payload), et une deuxième copie divergerait au premier ajustement.
 */
function joursDepuisFlags(flags: readonly boolean[] | null | undefined): JourSemaine[] {
  return (flags ?? [])
    .map((coche, i) => (coche ? (i as JourSemaine) : null))
    .filter((j): j is JourSemaine => j !== null);
}

/** Document collecté en mémoire pendant l'assistant, uploadé après la création/màj de l'employé. */
interface DocumentStage {
  nom: string;
  categorie: CategorieDocument;
  dateExpiration?: string;
  fichier: File;
}

@Component({
  selector: 'app-formulaire-employe',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    LucideAngularModule,
    SelecteurAgentComponent,
  ],
  templateUrl: './formulaire-employe.component.html',
  styleUrl: './formulaire-employe.component.scss',
})
export class FormulaireEmployeComponent implements OnInit, OnDestroy {

  // ─── Cycle de vie ─────────────────────────────────────────────────────────
  private destroy$ = new Subject<void>();

  // ─── Mode formulaire ──────────────────────────────────────────────────────
  isEditMode = false;
  employeId: string | null = null;

  // ─── Étapes ───────────────────────────────────────────────────────────────
  // L'étape « Contrat » n'est proposée qu'à la création : en modification, les
  // contrats se gèrent depuis l'onglet Contrats de la fiche employé.
  etapeActuelle = 1;
  etapes: string[] = [
    'Identité',
    'Poste & Affectation',
    'Contacts',
    'Documents',
    'Récapitulatif',
  ];

  /** Libellé de l'étape en cours — les positions variant selon le mode. */
  get etapeCourante(): string {
    return this.etapes[this.etapeActuelle - 1];
  }

  // ─── État UI ──────────────────────────────────────────────────────────────
  loading = false;
  enregistrement = false;
  erreurEtape: string | null = null;

  // ─── Photo ────────────────────────────────────────────────────────────────
  photoFile: File | null = null;
  previewUrl: string | null = null;
  /** True quand previewUrl est un ObjectURL local à révoquer au nettoyage. */
  private previewUrlIsObject = false;

  // ─── Formulaire réactif (multi-étapes via sous-FormGroup) ─────────────────
  employeForm!: FormGroup;
  // photoUrl reste hors du FormGroup pour rester silencieux
  photoUrl = '';

  // ─── Listes de référence ──────────────────────────────────────────────────
  departements: string[] = [];
  postes: string[] = [];
  /**
   * Supérieur choisi par la recherche serveur (1d-2 : plus de liste de 500 fiches). Seul son id
   * part ; le nom est calculé par le serveur à la lecture, jamais envoyé.
   */
  superieurSelectionne: IdentiteEmployeDto | null = null;

  // ─── Sites (affectations multiples avec tranche horaire) ──────────────────
  /**
   * Options proposées dans le `<select>` de chaque ligne : sites actifs du référentiel, plus les
   * sites déjà affectés qui n'y sont plus (désactivés), pour qu'une ligne reste lisible.
   * Lot 1 / 1d : la valeur choisie est l'**identifiant** du site (`siteId`), qui fait foi côté
   * serveur ; le nom n'est qu'un affichage.
   */
  sitesDisponibles: { id: string; nom: string }[] = [];
  /** Sites actifs du référentiel (`GET /api/referentiels/sites`) : id → nom officiel. */
  private sitesReferentiel = new Map<string, string>();
  /** Clés ({@link cleSite}) des sites déjà rattachés en base (édition) : ne se bloquent pas eux-mêmes. */
  private sitesInitiaux = new Set<string>();

  readonly statutOptions = [
    { valeur: 'ACTIF', libelle: 'Actif' },
    { valeur: 'EN_PERIODE_ESSAI', libelle: 'En période d\'essai' },
    { valeur: 'SUSPENDU', libelle: 'Suspendu' },
    { valeur: 'SORTI', libelle: 'Sorti' },
  ];

  readonly joursTravailOptions = OPTIONS_JOURS_TRAVAIL;
  readonly jourReposOptions = OPTIONS_JOUR_REPOS;
  readonly joursSemaineOptions = OPTIONS_JOUR_SEMAINE;

  /**
   * Le champ « Jour de repos » n'est rendu que pour les rythmes de plus de cinq jours :
   * en `LUN_VEN`, la semaine ouvrée porte déjà ses deux jours de repos. Sans objet aussi
   * en « Jours personnalisés », où les cases cochées disent déjà tout.
   */
  jourReposVisible(ligne: AbstractControl): boolean {
    return jourReposApplicable(ligne.get('joursTravail')?.value);
  }

  /** Les sept cases « jours travaillés » ne sont rendues que pour un rythme personnalisé. */
  joursSemaineVisible(ligne: AbstractControl): boolean {
    return ligne.get('joursTravail')?.value === 'PERSONNALISE';
  }

  /** `FormArray` des sept cases d'une ligne d'affectation, adressé par le template. */
  joursSemaineFlags(ligne: AbstractControl): FormArray {
    return ligne.get('joursSemaineFlags') as FormArray;
  }

  /**
   * Jours cochés d'une ligne du formulaire (récapitulatif).
   *
   * ⚠ `getRawValue()` : sur une affectation close tout est désactivé, et `value` rendrait
   * un tableau vide — la ligne d'historique paraîtrait sans jours.
   */
  private joursSemaineCoches(ligne: AbstractControl): JourSemaine[] {
    return joursDepuisFlags(this.joursSemaineFlags(ligne)?.getRawValue() as boolean[]);
  }

  /** Même conversion, depuis la valeur brute du FormArray (construction du payload). */
  private joursSemaineDepuisFlags(a: LigneAffectationRaw): JourSemaine[] {
    return joursDepuisFlags(a.joursSemaineFlags);
  }

  /**
   * Valeur brute d'une ligne (`getRawValue()`) → affectation telle qu'envoyée au serveur.
   * Partagée par le payload et le contrôle de chevauchement, qui doivent juger la même chose.
   */
  private ligneVersAffectation(a: LigneAffectationRaw): AffectationSite {
    return {
      // Renvoyé tel quel : c'est lui qui permet au serveur de reconnaître une
      // affectation déjà persistée (et de refuser la disparition d'une ligne close).
      id: a.id ?? undefined,
      siteId: a.siteId || null,
      // Nom officiel du site choisi ; une ancienne ligne sans `siteId` garde son libellé.
      site: (a.siteId ? this.sitesReferentiel.get(a.siteId) ?? a.site ?? '' : a.site ?? '').trim(),
      horaireDebut: a.horaireDebut || undefined,
      horaireFin: a.horaireFin || undefined,
      dateEntree: this.toDateInput(a.dateEntree),
      dateSortie: this.toDateInput(a.dateSortie) ?? undefined,
      joursTravail: a.joursTravail,
      // ⚠ `null` explicite et non `undefined` : c'est ce qui permet de **retirer** un
      // jour de repos saisi par erreur. Avec `undefined`, le champ disparaîtrait du
      // payload et le serveur conserverait l'ancienne valeur — même piège que
      // `dateFin` d'une affectation de planning, réaffectée explicitement côté serveur.
      jourRepos: jourReposApplicable(a.joursTravail) ? (a.jourRepos ?? null) : null,
      // ⚠ **`null` dès que le rythme n'est pas personnalisé, et c'est essentiel** : la
      // liste fait autorité côté serveur dès qu'elle est non vide. Sans cette remise à
      // zéro, repasser de « Jours personnalisés » à « Lundi - Vendredi » laisserait les
      // anciens jours en base et le rythme choisi dans le `<select>` resterait ignoré.
      joursSemaine:
        a.joursTravail === 'PERSONNALISE' ? this.joursSemaineDepuisFlags(a) : null,
    };
  }

  // ─── Documents (étape 4 — collecte en mémoire, upload après création) ────────
  /** Formulaire de saisie d'un document à ajouter à la liste. */
  documentForm!: FormGroup;
  /** Fichier sélectionné pour le document en cours de saisie. */
  documentFile: File | null = null;
  dragOverDoc = false;
  /** Documents collectés, uploadés après la création/màj de l'employé. */
  documentsAjoutes: DocumentStage[] = [];
  /** Catégories proposées dans le select de l'étape Documents. */
  readonly categoriesDocument: { valeur: CategorieDocument; libelle: string }[] = [
    { valeur: 'CNI', libelle: "Carte d'identité" },
    { valeur: 'DIPLOME', libelle: 'Diplôme' },
    { valeur: 'CERTIFICAT', libelle: 'Certificat' },
    { valeur: 'ATTESTATION', libelle: 'Attestation' },
    { valeur: 'CONTRAT', libelle: 'Contrat' },
    { valeur: 'AUTRE', libelle: 'Autre' },
  ];

  // ─── Contrat (étape création uniquement — créé après l'employé) ──────────
  /** Formulaire du contrat initial. `employeId` est injecté à l'envoi. */
  contratForm!: FormGroup;
  /** Fichier du contrat (PDF/DOC), envoyé avec le contrat. */
  contratFile: File | null = null;
  dragOverContrat = false;

  private readonly referentielsApi = inject(ReferentielsService);
  /** Paie (1f) : n° IPRES/CSS et mode de paiement, visibles et modifiables avec le droit sensible SALAIRES seulement. */
  readonly voitSalaires = inject(DroitsService).sensible('SALAIRES');
  readonly MODES_PAIEMENT: { valeur: TypePaiement; libelle: string }[] = [
    { valeur: 'VIREMENT', libelle: 'Virement' },
    { valeur: 'CHEQUE', libelle: 'Chèque' },
    { valeur: 'ESPECES', libelle: 'Espèces' },
    { valeur: 'MOBILE_MONEY', libelle: 'Mobile money' },
  ];
  readonly paieForm = new FormGroup({
    numeroIpres: new FormControl('', { nonNullable: true }),
    numeroCss: new FormControl('', { nonNullable: true }),
    type: new FormControl<TypePaiement | ''>('', { nonNullable: true }),
    compte: new FormControl('', { nonNullable: true }),
    banque: new FormControl('', { nonNullable: true }),
  });

  constructor(
    private dossierEmployeService: DossierEmployeService,
    private terrainSiteClientService: TerrainSiteClientService,
    private documentEmployeService: DocumentEmployeService,
    private contratService: ContratService,
    private route: ActivatedRoute,
    private router: Router,
    private toastr: ToastrService,
    private fb: FormBuilder,
  ) {}

  // ─── Initialisation ───────────────────────────────────────────────────────
  ngOnInit(): void {
    this.initEmployeForm();
    this.documentForm = this.fb.group({
      nom: ['', Validators.required],
      categorie: ['', Validators.required],
      dateExpiration: [''],
    });
    this.employeId = this.route.snapshot.paramMap.get('id');
    this.isEditMode = !!this.employeId;

    // L'étape « Contrat » s'intercale entre Documents et Récapitulatif, à la création seulement.
    if (!this.isEditMode) {
      this.initContratForm();
      this.etapes.splice(this.etapes.indexOf('Récapitulatif'), 0, 'Contrat');
    }

    this.chargerReferentiels();
    this.chargerSitesClients();

    if (this.isEditMode && this.employeId) {
      this.chargerEmploye(this.employeId);
    }
  }

  /** Choix du supérieur : une fiche ne peut pas être son propre supérieur (le serveur refuse aussi, 400). */
  onSuperieurChoisi(e: IdentiteEmployeDto | null): void {
    if (e?.id && this.employeId && e.id === this.employeId) {
      this.toastr.warning('Une fiche ne peut pas être son propre supérieur hiérarchique.');
      this.posteGroup.get('superieurHierarchiqueId')?.setValue('');
      this.superieurSelectionne = null;
      return;
    }
    this.superieurSelectionne = e;
  }

  /**
   * Initialise le formulaire réactif organisé en 3 sous-FormGroup
   * (un par étape de saisie). Le 4ᵉ étape n'est qu'un récapitulatif.
   * Reproduit fidèlement les validations existantes (required + email).
   */
  private initEmployeForm(): void {
    this.employeForm = this.fb.group({
      // Étape 1
      identite: this.fb.group({
        agentId: ['', [Validators.required, Validators.pattern(/^\d{4}$/)]],
        matricule: ['', [Validators.required, Validators.maxLength(30)]],
        numeroIdentification: ['', Validators.required],
        nom: ['', Validators.required],
        prenom: ['', Validators.required],
        dateNaissance: [null, Validators.required],
        genre: ['HOMME', Validators.required],
        nationalite: ['', Validators.required],
        situationMatrimoniale: ['', Validators.required],
        nombreEnfants: [null, Validators.min(0)],
        // Enfants datés — c'est la date de naissance, et non le compteur, qui ouvre le
        // droit à congé supplémentaire par enfant.
        enfants: this.fb.array([]),
      }),
      // Étape 2
      poste: this.fb.group({
        poste: ['', Validators.required],
        departement: ['', Validators.required],
        // Affectations : sites + tranche horaire optionnelle. `siteAffecte` (rétro-compat)
        // n'est plus un champ de saisie : il est dérivé au moment de la sauvegarde.
        affectations: this.fb.array([], [
          this.auMoinsUnSiteValidator,
          (c: AbstractControl) => this.creneauxSansConflitValidator(c),
        ]),
        dateEmbauche: [null, Validators.required],
        statut: ['ACTIF', Validators.required],
        superieurHierarchiqueId: ['', Validators.required],
        dureeEssaiMois: [null],
      }),
      // Étape 3
      contacts: this.fb.group({
        telephone: ['', Validators.required],
        // Facultatif (règle du 16/12), comme côté serveur ; format contrôlé quand il est rempli.
        // Seule la création d'un compte INTERNE l'exige (400 du serveur sinon).
        email: ['', Validators.email],
        adresse: ['', Validators.required],
        contactUrgence: this.fb.group({
          nom: [''],
          lienParente: [''],
          telephone: [''],
        }),
      }),
    });

    // Validator dynamique : dureeEssaiMois requis si statut = EN_PERIODE_ESSAI
    this.posteGroup.get('statut')!.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((statut: string) => {
        const ctrl = this.posteGroup.get('dureeEssaiMois')!;
        if (statut === 'EN_PERIODE_ESSAI') {
          ctrl.setValidators([Validators.required, Validators.min(1)]);
        } else {
          ctrl.clearValidators();
          ctrl.setValue(null, { emitEvent: false });
        }
        ctrl.updateValueAndValidity();
      });
  }

  /** Raccourcis vers les sous-groupes pour le template. */
  get identiteGroup(): FormGroup { return this.employeForm.get('identite') as FormGroup; }
  get posteGroup(): FormGroup { return this.employeForm.get('poste') as FormGroup; }
  get contactsGroup(): FormGroup { return this.employeForm.get('contacts') as FormGroup; }
  get contactUrgenceGroup(): FormGroup { return this.contactsGroup.get('contactUrgence') as FormGroup; }

  /** FormArray des affectations (site + tranche horaire). */
  get affectations(): FormArray { return this.posteGroup.get('affectations') as FormArray; }

  /**
   * Fabrique une ligne d'affectation : site et date d'entrée requis, horaires
   * optionnels mais cohérents, jours de travail propres au site.
   *
   * ⚠ `dateSortie` naît **désactivée** : c'est ce qui matérialise « sortie inconnue,
   * l'employé est toujours en poste sur ce site ». L'utilisateur l'active par la case
   * à cocher le jour où il quitte le site. Un contrôle désactivé sortant de
   * `form.value`, la lecture du FormArray se fait partout via `getRawValue()`.
   */
  private creerLigneAffectation(a?: AffectationSite): FormGroup {
    const dateSortie = this.toDateInput(a?.dateSortie);
    // Normalisé par le modèle (7 ISO ramené à 0, doublons et valeurs hors bornes écartés) :
    // une liste venue du serveur ne doit pas cocher une case fantôme.
    const joursCoches = a ? joursSemaineExplicites(a) : [];
    const groupe = this.fb.group(
      {
        id: [a?.id ?? null],
        // Lot 1 / 1d : le site se choisit par son identifiant. `site` (nom) suit le choix ; une
        // ancienne ligne sans identifiant garde son libellé jusqu'à ce qu'on choisisse un site.
        siteId: [a?.siteId ?? ''],
        site: [a?.site ?? ''],
        horaireDebut: [a?.horaireDebut ?? ''],
        horaireFin: [a?.horaireFin ?? ''],
        dateEntree: [this.toDateInput(a?.dateEntree) ?? '', Validators.required],
        dateSortie: [{ value: dateSortie ?? '', disabled: !dateSortie }],
        joursTravail: [a?.joursTravail ?? 'LUN_VEN', Validators.required],
        // ⚠ Pas de `Validators.required` : le jour de repos est **optionnel**, et son
        // absence porte un sens — « repos le dimanche », le cas de tout le parc. L'exiger
        // rendrait invalide chaque fiche ouverte pour un tout autre motif.
        jourRepos: [a?.jourRepos ?? null],
        // Sept cases à cocher, **indexées par `getDay()`** : index 0 = dimanche … 6 = samedi.
        // ⚠ L'index EST la valeur métier. Le template itère sur `joursSemaineOptions` (lundi
        // → dimanche, ordre de lecture) et adresse le contrôle par son indice : découpler
        // l'ordre d'affichage de l'index de stockage évite la conversion la plus facile à
        // rater du module.
        //
        // ⚠ Un `FormArray` de booléens plutôt qu'un `FormControl<JourSemaine[]>` : `ngModel`
        // est interdit ici (ReactiveForms exclusivement), et surtout `disable()` d'un groupe
        // propage à ses descendants — une affectation close devient donc lecture seule sans
        // aucune garde manuelle, contrairement à la case « sortie renseignée » qui vit hors
        // du formulaire et doit porter son `[disabled]` à la main.
        joursSemaineFlags: this.fb.array(
          [0, 1, 2, 3, 4, 5, 6].map(i =>
            this.fb.control(joursCoches.includes(i as JourSemaine)),
          ),
        ),
      },
      { validators: [this.coherenceLigneValidator, siteRequisValidator] },
    );
    groupe.get('siteId')!.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((id) => {
      const nom = id ? this.sitesReferentiel.get(id) ?? this.sitesDisponibles.find(o => o.id === id)?.nom : null;
      groupe.get('site')!.setValue(nom ?? '', { emitEvent: false });
    });

    // Affectation close : elle appartient à l'historique de l'agent et n'est plus
    // modifiable. ⚠ Un groupe désactivé reste dans `getRawValue()`, donc dans le
    // payload — c'est ce qui garantit qu'un enregistrement ne l'efface pas. Inutile
    // aussi de brancher le contrôle de capacité : la ligne n'occupe plus de poste.
    if (a && affectationTerminee(a)) {
      groupe.disable();
      return groupe;
    }

    this.brancherControleCapacite(groupe);
    return groupe;
  }

  /** True si l'affectation `i` est close : lecture seule, non supprimable. */
  estCloturee(i: number): boolean {
    return this.affectations.at(i).disabled;
  }

  /** True si la date de sortie de la ligne `i` est renseignée (case cochée). */
  sortieRenseignee(i: number): boolean {
    const ligne = this.affectations.at(i);
    // Sur une ligne close, tout est désactivé : c'est la valeur qui fait foi.
    return ligne.disabled
      ? !!ligne.get('dateSortie')!.value
      : ligne.get('dateSortie')!.enabled;
  }

  /**
   * Bascule la case « Sortie renseignée ». Décocher **vide** le contrôle : une date
   * de sortie invisible mais persistée ferait sortir l'employé du site à son insu.
   */
  basculerDateSortie(i: number, actif: boolean): void {
    const ctrl = this.affectations.at(i).get('dateSortie')!;
    if (actif) {
      ctrl.enable();
    } else {
      ctrl.setValue('');
      ctrl.disable();
    }
  }

  /**
   * Contrôle du plafond `nombreMaxEmployes` du site à chaque changement de la ligne.
   * La valeur initiale d'un `fb.group` n'émet pas ⇒ l'hydratation en édition ne déclenche
   * rien ; seul un choix explicite de l'utilisateur lance la vérification. Le `switchMap`
   * annule un comptage obsolète si l'on change de site rapidement.
   */
  private brancherControleCapacite(groupe: FormGroup): void {
    const siteCtrl = groupe.get('siteId')!;
    siteCtrl.valueChanges
      .pipe(
        debounceTime(250),
        switchMap((valeur) => {
          const siteId = (valeur ?? '').trim();
          if (!siteId) return of(null);
          const nom = this.sitesReferentiel.get(siteId) ?? siteId;

          // Second créneau sur un site que l'agent occupe déjà : il n'y prend pas de
          // place supplémentaire (l'effectif compte des dossiers, pas des lignes). Un
          // vrai chevauchement est refusé par `creneauxSansConflitValidator`.
          if (this.siteSurUneAutreLigne(siteId, groupe)) return of(null);

          // Le serveur renvoie le plafond avec l'effectif ; sans plafond, rien n'est contrôlé.
          return this.terrainSiteClientService
            .compterEffectif(siteId, 'RH', { excludeEmployeId: this.employeId ?? undefined })
            .pipe(
              catchError(() => of(null)),
              map((eff) => (eff ? { eff, nom, siteId } : null)),
            );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe((res) => {
        if (!res) return;
        const { eff, nom, siteId } = res as { eff: EffectifSite; nom: string; siteId: string };
        if (eff.nombreMax == null) return;

        // `nombreActuel` exclut déjà l'employé courant (excludeEmployeId).
        const dejaRattache = this.sitesInitiaux.has(siteId);
        if (!dejaRattache && eff.nombreActuel >= eff.nombreMax) {
          this.toastr.error(messageSiteComplet(nom, eff));
          groupe.get('siteId')!.setValue('', { emitEvent: false });
          groupe.get('site')!.setValue('', { emitEvent: false });
          return;
        }
        // Occupation projetée après ajout de cet employé (qui occupera un poste).
        const apresAjout = eff.nombreActuel + 1;
        this.toastr.info(`Le site possède actuellement ${apresAjout} / ${eff.nombreMax}.`);
      });
  }

  /**
   * True si le site `siteId` est déjà présent dans une autre ligne **en cours** du FormArray.
   *
   * ⚠ Les lignes closes sont exclues : elles n'occupent plus de poste sur le site.
   */
  private siteSurUneAutreLigne(siteId: string, groupeCourant: FormGroup): boolean {
    return this.affectations.controls.some(
      c => c !== groupeCourant
        && c.enabled
        && c.get('siteId')?.value === siteId,
    );
  }

  // ─── Enfants à charge ─────────────────────────────────────────────────────

  /** FormArray des enfants (prénom + date de naissance). */
  get enfants(): FormArray { return this.identiteGroup.get('enfants') as FormArray; }

  /**
   * Fabrique une ligne d'enfant. `id` est un contrôle **caché** : sans lui,
   * `getRawValue()` le perdrait et le serveur ne reconnaîtrait plus la ligne
   * persistée — même raison que l'`id` des affectations.
   */
  private creerLigneEnfant(e?: EnfantEmploye): FormGroup {
    return this.fb.group({
      id: [e?.id ?? null],
      prenom: [e?.prenom ?? '', Validators.required],
      dateNaissance: [
        this.toDateInput(e?.dateNaissance) ?? '',
        [Validators.required, this.naissancePasDansLeFuturValidator],
      ],
    });
  }

  /** Une date de naissance ne peut pas être postérieure à aujourd'hui. */
  private naissancePasDansLeFuturValidator = (control: AbstractControl): ValidationErrors | null => {
    const valeur = (control.value ?? '') as string;
    if (!valeur) return null;
    // Comparaison lexicale sur `yyyy-MM-dd` : l'ordre ISO est exact, et la date du jour
    // est construite en local — `toISOString()` décalerait d'un jour selon le fuseau.
    return valeur.slice(0, 10) > this.dateDuJourLocale() ? { naissanceFuture: true } : null;
  };

  private dateDuJourLocale(): string {
    const d = new Date();
    const mois = `${d.getMonth() + 1}`.padStart(2, '0');
    const jour = `${d.getDate()}`.padStart(2, '0');
    return `${d.getFullYear()}-${mois}-${jour}`;
  }

  ajouterEnfant(): void {
    this.enfants.push(this.creerLigneEnfant());
    this.enfants.markAsTouched();
    this.synchroniserNombreEnfants();
  }

  retirerEnfant(i: number): void {
    this.enfants.removeAt(i);
    this.enfants.markAsTouched();
    this.synchroniserNombreEnfants();
  }

  /**
   * Aligne `nombreEnfants` sur la longueur de la liste dès qu'elle est renseignée.
   *
   * ⚠ Le contrôle n'est **jamais `disable()`** pour le rendre dérivé : un contrôle
   * désactivé sort de `form.value` et le compteur disparaîtrait du payload (même piège
   * que `dateSortie`). Il est seulement rendu `readonly` côté template. Liste vide ⇒ on
   * laisse la saisie manuelle, seul moyen pour un dossier antérieur de conserver son
   * compteur sans dates.
   */
  private synchroniserNombreEnfants(): void {
    if (this.enfants.length === 0) return;
    this.identiteGroup.get('nombreEnfants')!
      .setValue(this.enfants.length, { emitEvent: false });
  }

  /** True quand le compteur est piloté par la liste (champ en lecture seule). */
  get nombreEnfantsDerive(): boolean {
    return this.enfants.length > 0;
  }

  /**
   * Dossier antérieur : un compteur d'enfants mais aucune date de naissance. On invite
   * à les saisir — c'est le point d'entrée de la migration, le droit à congé
   * supplémentaire ne pouvant pas se calculer sans elles.
   */
  get enfantsSansDates(): number {
    const compteur = this.identiteGroup?.get('nombreEnfants')?.value ?? 0;
    return this.enfants.length === 0 && compteur > 0 ? compteur : 0;
  }

  /** Ajoute une ligne d'affectation vide et rafraîchit les options de sites. */
  ajouterAffectation(): void {
    this.affectations.push(this.creerLigneAffectation());
    this.affectations.markAsTouched();
  }

  /**
   * Retire la ligne d'affectation à l'index donné et recompose les options.
   * Garde explicite : une affectation close fait partie de l'historique de l'agent,
   * le masquage du bouton dans le template ne doit pas être la seule barrière.
   */
  retirerAffectation(i: number): void {
    if (this.estCloturee(i)) return;
    this.affectations.removeAt(i);
    this.affectations.markAsTouched();
    this.recomposerSitesDisponibles();
  }

  /** Erreur `aucunSite` si le FormArray ne contient aucune affectation. */
  private auMoinsUnSiteValidator(control: AbstractControl): ValidationErrors | null {
    return (control as FormArray).length === 0 ? { aucunSite: true } : null;
  }

  /**
   * Erreur `creneauEnConflit` (porte le nom du site) si deux lignes se chevauchent :
   * même site, même période, au moins un jour commun et plages horaires qui se recoupent
   * — voir `creneauxEnConflit`. Deux créneaux disjoints sur un même site (06:00–10:00 et
   * 15:00–19:00) sont admis.
   *
   * ⚠ Validateur de **FormArray** et non contrôle au changement de site : il est réévalué
   * à chaque modification d'horaire ou de jours, et ne vide jamais la saisie. Deux lignes
   * closes ne sont pas comparées — c'est de l'historique, déjà accepté par le serveur.
   */
  private creneauxSansConflitValidator(control: AbstractControl): ValidationErrors | null {
    const tableau = control as FormArray;
    const lignes = tableau.controls.map(c => ({
      actif: c.enabled,
      affectation: this.ligneVersAffectation(c.getRawValue() as LigneAffectationRaw),
    }));
    for (let i = 0; i < lignes.length; i++) {
      for (let j = i + 1; j < lignes.length; j++) {
        if (!lignes[i].actif && !lignes[j].actif) continue;
        if (!lignes[i].affectation.site || !lignes[j].affectation.site) continue;
        if (creneauxEnConflit(lignes[i].affectation, lignes[j].affectation)) {
          return { creneauEnConflit: lignes[i].affectation.site.trim() };
        }
      }
    }
    return null;
  }

  /**
   * Cohérence d'une ligne d'affectation :
   * - `horaireIncoherent` si début ET fin sont saisis avec début >= fin ;
   * - `sortieAvantEntree` si la date de sortie (activée) précède la date d'entrée.
   *
   * ⚠ `dateSortie` est désactivée tant que la sortie est inconnue — son contrôle est
   * lu directement (et non via `group.value`, qui l'omettrait), mais la règle ne
   * s'applique que s'il est `enabled`.
   */
  private coherenceLigneValidator(group: AbstractControl): ValidationErrors | null {
    // « Jours personnalisés » sans aucune case cochée : la ligne ne dit rien du rythme. Le
    // serveur refuse cette combinaison, car elle retomberait sur son échelon permissif —
    // donc sur zéro absence, l'inverse de ce que la RH croit avoir saisi.
    // ⚠ `getRawValue()` et non `value` : sur une ligne close le FormArray est désactivé et
    // `value` rendrait un tableau vide, faisant échouer une ligne d'historique intouchable.
    if (group.get('joursTravail')?.value === 'PERSONNALISE') {
      const flags = group.get('joursSemaineFlags') as FormArray | null;
      const aucun = !flags || (flags.getRawValue() as boolean[]).every(coche => !coche);
      if (aucun) return { joursPersonnalisesVides: true };
    }

    const debut = group.get('horaireDebut')?.value;
    const fin = group.get('horaireFin')?.value;
    if (debut && fin && debut >= fin) {
      return { horaireIncoherent: true };
    }

    const sortieCtrl = group.get('dateSortie');
    const entree = group.get('dateEntree')?.value;
    if (sortieCtrl?.enabled && sortieCtrl.value && entree && sortieCtrl.value < entree) {
      return { sortieAvantEntree: true };
    }
    return null;
  }

  ngOnDestroy(): void {
    this.revoquerPreviewUrlSiObjet();
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ─── Chargement des données ───────────────────────────────────────────────
  private chargerReferentiels(): void {
    // Départements et postes restent dérivés des employés existants ; les sites,
    // eux, proviennent désormais du référentiel « Sites clients » (cf. chargerSitesClients()).
    this.dossierEmployeService
      .getValeursFiltres()
      .pipe(
        catchError(() => of({ departements: [], sites: [], postes: [] })),
        takeUntil(this.destroy$),
      )
      .subscribe(({ departements, postes }) => {
        this.departements = departements;
        this.postes = postes;
      });
  }

  /**
   * Charge les sites proposés dans la fiche employé depuis le référentiel site (lot 1 / 1d,
   * `GET /api/referentiels/sites`, sites actifs, au plus 200 : la limite du serveur). Renommer un
   * site là-bas se répercute ici : la fiche n'en garde que l'identifiant.
   */
  private chargerSitesClients(): void {
    this.referentielsApi
      .rechercherSitesReferentiel({ actif: true, size: 200 })
      .pipe(
        catchError(() => of({ content: [] })),
        takeUntil(this.destroy$),
      )
      .subscribe((page) => {
        this.sitesReferentiel.clear();
        (page.content ?? []).forEach(s => {
          if (s.id) this.sitesReferentiel.set(s.id, (s.nom ?? s.code ?? s.id).trim());
        });
        this.recomposerSitesDisponibles();
      });
  }

  /**
   * Recompose les options du `<select>` de chaque ligne. Robuste face à la course entre
   * `chargerSitesClients()` et `chargerEmploye()` : on réunit toujours le référentiel et les sites
   * déjà affectés, de sorte qu'un site affecté puis désactivé reste affiché sur sa ligne.
   */
  /**
   * Options suivies par identifiant : quand la liste du référentiel arrive après la fiche, l'option
   * déjà choisie est gardée au lieu d'être recréée, sinon la liste affichait « — Sélectionner — »
   * alors que le contrôle portait bien le site (course relevée par l'e2e affectation-site).
   */
  readonly suivreSite = (_: number, s: { id: string }): string => s.id;

  private recomposerSitesDisponibles(): void {
    const options = new Map(this.sitesReferentiel);
    this.affectations.controls.forEach(c => {
      const id = c.get('siteId')?.value;
      if (id && !options.has(id)) options.set(id, (c.get('site')?.value ?? '').trim() || id);
    });
    this.sitesDisponibles = [...options.entries()]
      .map(([id, nom]) => ({ id, nom }))
      .sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));
  }

  /**
   * Message d'une ligne dont le site n'est plus sélectionnable : ancien libellé sans site du
   * référentiel (à choisir dans la liste), ou site désactivé depuis. `null` si tout va bien.
   */
  avertissementSite(ligne: AbstractControl): string | null {
    const id = ligne.get('siteId')?.value;
    const libelle = (ligne.get('site')?.value ?? '').trim();
    if (!id) return libelle ? `Ancien libellé « ${libelle} » : choisissez le site dans la liste.` : null;
    if (this.sitesReferentiel.size > 0 && !this.sitesReferentiel.has(id)) return 'Site désactivé dans le référentiel.';
    return null;
  }

  /**
   * Normalise une date renvoyée par le backend (ISO datetime, ISO date, objet Date
   * ou tableau [y,m,d]) vers le format `yyyy-MM-dd` attendu à la fois par
   * `<input type="date">` (affichage) et par le backend (parsing `LocalDate`).
   * Sans cette normalisation, une valeur `"1990-05-20T00:00:00.000+00:00"` reste
   * stockée telle quelle dans le FormControl puis est renvoyée verbatim → 400.
   */
  private toDateInput(valeur: unknown): string | null {
    if (!valeur) return null;
    if (typeof valeur === 'string') {
      // "1990-05-20T00:00:00.000+00:00" ou "1990-05-20" → 10 premiers caractères
      return valeur.length >= 10 ? valeur.slice(0, 10) : valeur;
    }
    if (Array.isArray(valeur) && valeur.length >= 3) {
      const [y, m, d] = valeur as number[];
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    if (valeur instanceof Date && !isNaN(valeur.getTime())) {
      return valeur.toISOString().slice(0, 10);
    }
    return null;
  }

  /**
   * Champs de paie envoyés (1f). Sans le droit SALAIRES, rien n'est envoyé : le serveur conserve
   * les valeurs (une valeur envoyée sans le droit serait refusée en 403 `CHAMP_SENSIBLE`).
   * Avec le droit : chaîne vide pour effacer un numéro en modification, comme l'e-mail.
   */
  champsPaie(): Partial<DossierEmploye> {
    if (!this.voitSalaires) return {};
    const p = this.paieForm.getRawValue();
    const texte = (v: string) => v.trim() || (this.isEditMode ? '' : undefined);
    const avecCompte = p.type === 'VIREMENT' || p.type === 'CHEQUE' || p.type === 'MOBILE_MONEY';
    return {
      numeroIpres: texte(p.numeroIpres),
      numeroCss: texte(p.numeroCss),
      modePaiement: p.type
        ? { type: p.type, compte: avecCompte ? p.compte.trim() || undefined : undefined,
            banque: avecCompte ? p.banque.trim() || undefined : undefined }
        : undefined,
    };
  }

  private chargerEmploye(id: string): void {
    this.loading = true;
    this.dossierEmployeService.getEmployeById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (employe) => {
          this.photoUrl = employe.photoUrl ?? '';
          if (employe.photoUrl && employe.id) {
            this.chargerPhotoBlob(employe.id);
          }

          // Hydrate les sous-FormGroup
          this.employeForm.patchValue({
            identite: {
              agentId: employe.agentId ?? '',
              matricule: employe.matricule ?? '',
              numeroIdentification: employe.numeroIdentification ?? '',
              nom: employe.nom,
              prenom: employe.prenom,
              dateNaissance: this.toDateInput(employe.dateNaissance),
              genre: employe.genre,
              nationalite: employe.nationalite,
              situationMatrimoniale: employe.situationMatrimoniale ?? '',
              nombreEnfants: employe.nombreEnfants ?? null,
            },
            poste: {
              poste: employe.poste,
              departement: employe.departement,
              // siteAffecte est géré par la sélection multi-sites (cf. ci-dessous)
              dateEmbauche: this.toDateInput(employe.dateEmbauche),
              statut: employe.statut,
              superieurHierarchiqueId: employe.superieurHierarchiqueId ?? '',
              dureeEssaiMois: employe.dureeEssaiMois ?? null,
            },
            contacts: {
              telephone: employe.telephone,
              email: employe.email ?? '',
              adresse: employe.adresse,
              contactUrgence: employe.contactUrgence ?? { nom: '', lienParente: '', telephone: '' },
            },
          });
          this.paieForm.reset({
            numeroIpres: employe.numeroIpres ?? '',
            numeroCss: employe.numeroCss ?? '',
            type: employe.modePaiement?.type ?? '',
            compte: employe.modePaiement?.compte ?? '',
            banque: employe.modePaiement?.banque ?? '',
          });

          // Hydrate le FormArray des enfants. ⚠ Une liste vide avec un `nombreEnfants`
          // non nul (dossier antérieur à la saisie datée) ne fabrique **aucune ligne
          // vide** : le formulaire serait invalide d'emblée sur une fiche que
          // l'utilisateur n'ouvre peut-être que pour corriger un téléphone. Un encart
          // l'invite à les saisir (cf. `enfantsSansDates`).
          this.enfants.clear();
          (employe.enfants ?? []).forEach(e => this.enfants.push(this.creerLigneEnfant(e)));

          // Hydrate le FormArray des affectations. Priorité au champ structuré
          // `affectations` ; sinon fallback rétro-compat sur la string `siteAffecte`
          // (une ligne par site, sans horaire). ⚠ Les lignes dérivées doivent porter
          // une date d'entrée et des jours de travail, sinon une fiche antérieure au
          // rattachement de ces champs au site s'ouvrirait invalide : on retombe sur
          // la date d'embauche et la semaine ouvrée par défaut.
          this.affectations.clear();
          const affectations: AffectationSite[] = employe.affectations?.length
            ? employe.affectations
            : splitSites(employe.siteAffecte).map(site => ({
                site,
                dateEntree: this.toDateInput(employe.dateEmbauche),
                joursTravail: 'LUN_VEN' as const,
              }));
          // Mémorise les sites déjà rattachés pour ne pas les bloquer contre eux-mêmes.
          // ⚠ Les affectations closes en sont exclues : l'agent n'y occupe plus de poste,
          // et l'y réaffecter doit repasser par le contrôle de plafond du site.
          this.sitesInitiaux = new Set(
            affectations
              .filter(a => !affectationTerminee(a))
              .map(a => a.siteId ?? '')
              .filter(Boolean),
          );
          affectations.forEach(a => this.affectations.push(this.creerLigneAffectation(a)));
          this.recomposerSitesDisponibles();

          this.loading = false;
        },
        error: () => {
          this.toastr.error('Impossible de charger les données de l\'employé.', 'Erreur');
          this.loading = false;
          this.router.navigate(['../'], { relativeTo: this.route });
        },
      });
  }

  // ─── Navigation entre étapes ──────────────────────────────────────────────
  etapeSuivante(): void {
    this.erreurEtape = null;

    if (!this.validerEtape()) {
      return;
    }

    if (this.etapeActuelle < this.etapes.length) {
      this.etapeActuelle++;
    }
  }

  etapePrecedente(): void {
    this.erreurEtape = null;
    if (this.etapeActuelle > 1) {
      this.etapeActuelle--;
    }
  }

  /**
   * Valide uniquement le sous-FormGroup correspondant à l'étape courante.
   * Reproduit la logique d'origine étape par étape.
   */
  private validerEtape(): boolean {
    let groupe: FormGroup | null = null;
    let messageErreur = '';

    // Étape « Contrat » : optionnelle, mais cohérente dès qu'elle est entamée.
    if (this.etapeCourante === 'Contrat') {
      return this.validerEtapeContrat();
    }

    switch (this.etapeActuelle) {
      case 1:
        groupe = this.identiteGroup;
        messageErreur = 'Veuillez remplir tous les champs obligatoires de l\'identité.';
        break;
      case 2:
        groupe = this.posteGroup;
        messageErreur = 'Veuillez remplir tous les champs obligatoires du poste.';
        break;
      case 3:
        groupe = this.contactsGroup;
        messageErreur = 'Veuillez remplir tous les champs obligatoires des contacts.';
        break;
      default:
        return true;
    }

    groupe.markAllAsTouched();
    if (groupe.invalid) {
      this.erreurEtape = messageErreur;
      return false;
    }
    return true;
  }

  /**
   * L'étape Contrat peut être passée sans rien saisir (l'employé est alors créé
   * sans contrat). Dès qu'elle est entamée, les champs obligatoires s'appliquent.
   */
  private validerEtapeContrat(): boolean {
    if (!this.contratRenseigne) return true;

    this.contratForm.markAllAsTouched();

    if (!this.contratForm.get('dateDebut')?.value) {
      this.erreurEtape = 'La date de début du contrat est obligatoire.';
      return false;
    }
    if (this.isDateFinRequired && !this.contratForm.get('dateFin')?.value) {
      this.erreurEtape = 'La date de fin est obligatoire pour ce type de contrat.';
      return false;
    }
    if (this.contratForm.invalid) {
      this.erreurEtape = 'Veuillez corriger les champs du contrat.';
      return false;
    }
    return true;
  }

  // ─── Récupération du binaire photo (endpoint protégé par JWT) ────────────
  private chargerPhotoBlob(id: string): void {
    this.dossierEmployeService
      .getPhotoBlob(id)
      .pipe(
        catchError(() => of(null)),
        takeUntil(this.destroy$),
      )
      .subscribe(blob => {
        if (blob) {
          this.revoquerPreviewUrlSiObjet();
          this.previewUrl = URL.createObjectURL(blob);
          this.previewUrlIsObject = true;
        }
      });
  }

  private revoquerPreviewUrlSiObjet(): void {
    if (this.previewUrlIsObject && this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
    }
    this.previewUrlIsObject = false;
  }

  // ─── Gestion de la photo ──────────────────────────────────────────────────
  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) {
      return;
    }

    const fichier = input.files[0];
    const typesAcceptes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!typesAcceptes.includes(fichier.type)) {
      this.toastr.warning('Seuls les formats JPG, PNG et WebP sont acceptés.', 'Format invalide');
      return;
    }

    if (fichier.size > 5 * 1024 * 1024) {
      this.toastr.warning('La photo ne doit pas dépasser 5 Mo.', 'Fichier trop lourd');
      return;
    }

    this.photoFile = fichier;

    const reader = new FileReader();
    reader.onload = (e) => {
      this.revoquerPreviewUrlSiObjet();
      this.previewUrl = e.target?.result as string;
    };
    reader.readAsDataURL(fichier);
  }

  supprimerPhoto(): void {
    this.photoFile = null;
    this.revoquerPreviewUrlSiObjet();
    this.previewUrl = null;
    this.photoUrl = '';
  }

  // ─── Documents (étape 4) ──────────────────────────────────────────────────
  onDocFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.documentFile = input.files[0];
    }
  }

  onDocDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOverDoc = true;
  }

  onDocDragLeave(): void {
    this.dragOverDoc = false;
  }

  onDocDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOverDoc = false;
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.documentFile = event.dataTransfer.files[0];
    }
  }

  /** Ajoute le document en cours de saisie à la liste (collecte en mémoire). */
  ajouterDocument(): void {
    if (this.documentForm.invalid || !this.documentFile) {
      this.documentForm.markAllAsTouched();
      this.toastr.warning(
        'Renseignez le nom, la catégorie et sélectionnez un fichier.',
        'Document incomplet',
      );
      return;
    }
    const v = this.documentForm.value;
    this.documentsAjoutes.push({
      nom: v.nom,
      categorie: v.categorie,
      dateExpiration: v.dateExpiration || undefined,
      fichier: this.documentFile,
    });
    this.documentForm.reset({ nom: '', categorie: '', dateExpiration: '' });
    this.documentFile = null;
  }

  retirerDocument(index: number): void {
    this.documentsAjoutes.splice(index, 1);
  }

  libelleCategorieDocument(categorie: CategorieDocument): string {
    return this.categoriesDocument.find(c => c.valeur === categorie)?.libelle ?? categorie;
  }

  /**
   * Upload les documents collectés (`documentsAjoutes`) pour l'employé `employeId`,
   * puis exécute `onDone`. Si aucun document, appelle `onDone` directement. Un échec
   * partiel n'empêche pas la finalisation (toast d'avertissement).
   */
  private televerserDocuments(employeId: string, onDone: () => void): void {
    if (this.documentsAjoutes.length === 0) {
      onDone();
      return;
    }

    const requetes = this.documentsAjoutes.map(doc => {
      const fd = new FormData();
      fd.append('employeId', employeId);
      fd.append('nom', doc.nom);
      fd.append('categorie', doc.categorie);
      if (doc.dateExpiration) {
        fd.append('dateExpiration', doc.dateExpiration);
      }
      fd.append('fichier', doc.fichier);
      return this.documentEmployeService.uploadDocument(fd).pipe(
        catchError(() => of(null)),
      );
    });

    forkJoin(requetes)
      .pipe(takeUntil(this.destroy$))
      .subscribe(resultats => {
        const echecs = resultats.filter(r => r === null).length;
        if (echecs > 0) {
          this.toastr.warning(
            `${echecs} document(s) n'ont pas pu être envoyés. Vous pourrez les rajouter depuis la fiche de l'employé.`,
            'Documents partiellement enregistrés',
          );
        }
        onDone();
      });
  }

  // ─── Contrat (étape création uniquement) ─────────────────────────────────
  /**
   * Formulaire du contrat initial. Volontairement sans contrôle `employeId`
   * (inconnu tant que l'employé n'existe pas) ni `Validators.required` sur
   * `dateDebut` : l'étape est optionnelle, la contrainte est portée par
   * `validerEtape()` dès lors que l'utilisateur a commencé à la remplir.
   */
  private initContratForm(): void {
    this.contratForm = this.fb.group({
      typeContrat: ['CDI' as TypeContrat, Validators.required],
      dateDebut: [null],
      dateFin: [null],
      statut: ['ACTIF'],
      clauses: [''],
      joursAvantAlerte: [30],
    });

    // dateFin est requise pour tout type de contrat autre que le CDI.
    this.contratForm.get('typeContrat')!.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((type: TypeContrat) => {
        const dateFinCtrl = this.contratForm.get('dateFin')!;
        if (type === 'CDI') {
          dateFinCtrl.clearValidators();
          dateFinCtrl.setValue(null);
        } else {
          dateFinCtrl.setValidators(Validators.required);
        }
        dateFinCtrl.updateValueAndValidity();
      });
  }

  /** L'utilisateur a-t-il commencé à renseigner un contrat ? (le type a une valeur par défaut) */
  get contratRenseigne(): boolean {
    return !!this.contratForm?.get('dateDebut')?.value || !!this.contratFile;
  }

  get isDateFinRequired(): boolean {
    return this.contratForm?.get('typeContrat')?.value !== 'CDI';
  }

  get showJoursAlerte(): boolean {
    const type = this.contratForm?.get('typeContrat')?.value;
    return type === 'CDD' || type === 'STAGE';
  }

  onContratFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.contratFile = input.files[0];
    }
  }

  onContratDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOverContrat = true;
  }

  onContratDragLeave(): void {
    this.dragOverContrat = false;
  }

  onContratDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOverContrat = false;
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.contratFile = event.dataTransfer.files[0];
    }
  }

  retirerFichierContrat(): void {
    this.contratFile = null;
  }

  formatFileSize(bytes?: number): string {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  }

  /**
   * Crée le contrat initial pour l'employé `employeId` si l'étape a été renseignée,
   * puis exécute `onDone`. Comme pour les documents, un échec n'annule pas la
   * création de l'employé (déjà persistée) : simple avertissement.
   */
  private creerContratSiRenseigne(employeId: string, onDone: () => void): void {
    if (!this.contratRenseigne) {
      onDone();
      return;
    }

    const v = this.contratForm.value;
    const payload = {
      ...v,
      employeId,
      dateDebut: this.toDateInput(v.dateDebut),
      dateFin: v.dateFin ? this.toDateInput(v.dateFin) : null,
    };

    const fd = new FormData();
    fd.append('contrat', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
    if (this.contratFile) {
      fd.append('fichier', this.contratFile, this.contratFile.name);
    }

    this.contratService.creerContrat(fd)
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe(res => {
        if (!res) {
          this.toastr.warning(
            "Le contrat n'a pas pu être enregistré. Vous pourrez l'ajouter depuis la fiche de l'employé.",
            'Contrat non enregistré',
          );
        }
        onDone();
      });
  }

  // ─── Sauvegarde ───────────────────────────────────────────────────────────
  sauvegarder(): void {
    if (this.employeForm.invalid) {
      this.employeForm.markAllAsTouched();
      this.toastr.warning('Veuillez corriger les erreurs du formulaire.', 'Formulaire incomplet');
      return;
    }

    this.enregistrement = true;

    // Reconstitue l'objet DossierEmploye à partir des sous-FormGroup
    const v = this.employeForm.value;
    // 1d-2 : superieurHierarchiqueId seul ; le nom du supérieur n'est plus envoyé.
    const employePayload = {
      photoUrl: this.photoUrl,
      ...v.identite,
      ...v.poste,
      ...v.contacts,
    };
    // E-mail facultatif : vide → absent à la création ; en modification, chaîne vide pour effacer
    // une adresse existante (le serveur ignore un champ nul en mise à jour).
    const email = String(v.contacts?.email ?? '').trim();
    employePayload.email = email || (this.isEditMode ? '' : undefined);

    Object.assign(employePayload, this.champsPaie());

    // Défense : garantit le format "yyyy-MM-dd" (le backend parse en LocalDate)
    employePayload.dateNaissance = this.toDateInput(employePayload.dateNaissance);
    employePayload.dateEmbauche = this.toDateInput(employePayload.dateEmbauche);

    // Affectations : on nettoie les lignes (site requis) et on dérive `siteAffecte`
    // (noms joints par « - ») pour la rétro-compatibilité (liste, pointage, filtres).
    // ⚠ Lecture via `getRawValue()` et non `v.poste.affectations` : `dateSortie` est
    // désactivée tant que la sortie est inconnue, et un contrôle désactivé est absent
    // de `form.value` — une sortie renseignée serait silencieusement perdue.
    const affectations: AffectationSite[] = (this.affectations.getRawValue() ?? [])
      .filter((a: LigneAffectationRaw) => a.siteId || (a.site ?? '').trim())
      .map((a: LigneAffectationRaw) => this.ligneVersAffectation(a));
    employePayload.affectations = affectations;
    // Dédoublonné : deux créneaux sur un même site ne font qu'un site.
    employePayload.siteAffecte = [...new Set(affectations.map(a => a.site))].join(SEPARATEUR_SITES);

    // Enfants : lignes incomplètes écartées, dates forcées en "yyyy-MM-dd".
    // ⚠ `getRawValue()` là aussi — et l'`id` doit faire le voyage, c'est lui qui permet
    // au serveur de reconnaître une ligne déjà persistée.
    employePayload.enfants = (this.enfants.getRawValue() ?? [])
      .filter((e: EnfantEmploye) => (e.prenom ?? '').trim() && e.dateNaissance)
      .map((e: EnfantEmploye) => ({
        id: e.id ?? undefined,
        prenom: e.prenom.trim(),
        dateNaissance: this.toDateInput(e.dateNaissance),
      }));

    const formData = new FormData();
    const employeJson = JSON.stringify(employePayload);
    formData.append('dossier', new Blob([employeJson], { type: 'application/json' }));

    if (this.photoFile) {
      formData.append('photo', this.photoFile, this.photoFile.name);
    }

    if (this.isEditMode && this.employeId) {
      const idEmploye = this.employeId;
      this.dossierEmployeService.modifierEmploye(idEmploye, formData)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: () => {
            this.televerserDocuments(idEmploye, () => {
              this.toastr.success('Employé modifié avec succès.', 'Succès');
              this.router.navigate(['../../'], { relativeTo: this.route });
            });
          },
          error: (err: HttpErrorResponse) => {
            this.toastr.error(this.messageErreurServeur(err, 'modification'), 'Erreur');
            this.enregistrement = false;
          },
        });
    } else {
      this.dossierEmployeService.creerEmploye(formData)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (employe) => {
            // Cascade : documents, puis contrat initial — chaque étape tolérante aux pannes.
            this.televerserDocuments(employe.id!, () =>
              this.creerContratSiRenseigne(employe.id!, () => {
                this.toastr.success('Employé créé avec succès.', 'Succès');
                this.router.navigate(['../'], { relativeTo: this.route });
              }));
          },
          error: (err: HttpErrorResponse) => {
            this.toastr.error(this.messageErreurServeur(err, 'création'), 'Erreur');
            this.enregistrement = false;
          },
        });
    }
  }

  /**
   * Extrait un message lisible de la réponse d'erreur serveur si disponible
   * (`err.error.message` ou `err.error.error`), sinon un message générique.
   * Évite d'être aveugle sur la vraie cause d'un 400/422.
   */
  private messageErreurServeur(err: HttpErrorResponse, action: string): string {
    const corps = err?.error;
    const detail =
      (corps && typeof corps === 'object' && (corps.message || corps.error)) ||
      (typeof corps === 'string' ? corps : null);
    return detail
      ? `Erreur lors de la ${action} : ${detail}`
      : `Une erreur est survenue lors de la ${action}.`;
  }

  // ─── Annulation ───────────────────────────────────────────────────────────
  annuler(): void {
    if (this.isEditMode) {
      this.router.navigate(['../../'], { relativeTo: this.route });
    } else {
      this.router.navigate(['../'], { relativeTo: this.route });
    }
  }

  // ─── Utilitaires template ─────────────────────────────────────────────────
  get titreFormulaire(): string {
    return this.isEditMode ? 'Modifier un employé' : 'Nouvel employé';
  }

  get libelleStatut(): string {
    const statut = this.posteGroup?.get('statut')?.value;
    return this.statutOptions.find((s) => s.valeur === statut)?.libelle ?? '';
  }

  /**
   * Rythme d'une ligne du récapitulatif : « Lundi, Mercredi, Vendredi » pour des jours
   * explicites, sinon « Lundi - Samedi (repos mardi) ».
   *
   * ⚠ Un seul helper là où le template composait auparavant `libelleJoursTravail` et
   * `libelleReposLigne` : les trois cas (jours explicites, rythme + repos, rythme seul)
   * sont tranchés par `libelleRythmeAffectation`, point unique de vérité du modèle.
   */
  libelleRythmeLigne(ligne: AbstractControl): string {
    return libelleRythmeAffectation({
      joursTravail: ligne.get('joursTravail')?.value,
      jourRepos: ligne.get('jourRepos')?.value,
      joursSemaine: this.joursSemaineCoches(ligne),
    });
  }

  get libelleGenre(): string {
    return this.identiteGroup?.get('genre')?.value === 'HOMME' ? 'Homme' : 'Femme';
  }

  get libelleSituation(): string {
    const v = this.identiteGroup?.get('situationMatrimoniale')?.value;
    if (v === 'MARIE') return 'Marié(e)';
    if (v === 'CELIBATAIRE') return 'Célibataire';
    if (v === 'DIVORCE') return 'Divorcé(e)';
    if (v === 'VEUF') return 'Veuf(ve)';
    return '';
  }
}
