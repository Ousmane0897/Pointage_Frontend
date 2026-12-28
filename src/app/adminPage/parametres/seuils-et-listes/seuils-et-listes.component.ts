import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterModule } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrService } from 'ngx-toastr';
import { forkJoin, of, Subject } from 'rxjs';
import { finalize, switchMap, takeUntil } from 'rxjs/operators';

import { ParametresService, dureeEnTexte } from '../../../services/parametres.service';
import {
  DefinitionParametre,
  ElementListe,
  ListeChoix,
  ModuleParametres,
  VersionParametre,
} from '../../../models/parametres.model';
import { PanneauProgrammationComponent, aujourdhuiIso, MOTIF_MIN } from './panneau-programmation/panneau-programmation.component';

interface LigneParametre {
  definition: DefinitionParametre;
  valeur: unknown;
  futures: VersionParametre[];
  historique: VersionParametre[];
  ouvert: boolean;
}

type Onglet = ModuleParametres | 'listes';

/**
 * Écran « Seuils et listes » (Paramètres et accès, CDC §13.4 ; lot 1 / 1c, décision D7).
 *
 * Une page par module : pour chaque règle chiffrée, la valeur en vigueur, les valeurs programmées
 * (annulables avant leur date, avec motif) et l'historique ; « Programmer » ouvre le panneau
 * latéral. Les valeurs composites (barèmes) s'éditent dans l'écran de leur module. Onglet
 * Listes : éléments datés des listes de choix, ajout et clôture.
 *
 * Réservé au super-admin tant que le droit `parametres.seuils` n'est pas branché (1g).
 */
@Component({
  selector: 'app-seuils-et-listes',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LucideAngularModule, PanneauProgrammationComponent],
  templateUrl: './seuils-et-listes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeuilsEtListesComponent implements OnInit, OnDestroy {

  readonly ONGLETS: { id: Onglet; libelle: string }[] = [
    { id: 'entreprise', libelle: 'Entreprise' },
    { id: 'rh', libelle: 'RH' },
    { id: 'terrain', libelle: 'Terrain' },
    { id: 'stock', libelle: 'Stock' },
    { id: 'productionChimie', libelle: 'Production chimie' },
    { id: 'fichiers', libelle: 'Fichiers' },
    { id: 'listes', libelle: 'Listes de choix' },
  ];
  readonly MOTIF_MIN = MOTIF_MIN;

  onglet: Onglet = 'stock';
  lignes: LigneParametre[] = [];
  chargement = false;

  // Panneau latéral
  panneauDefinition: DefinitionParametre | null = null;
  panneauVersion: VersionParametre | null = null;

  // Listes de choix
  listes: ListeChoix[] = [];
  listeChoisie = new FormControl<string>('', { nonNullable: true });
  ajout = new FormGroup({
    code: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9_]{1,60}$/)] }),
    libelle: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    ordre: new FormControl<number | null>(null),
    dateDebut: new FormControl<string>(aujourdhuiIso(), { nonNullable: true, validators: [Validators.required] }),
  });
  cloture = new FormGroup({
    dateFin: new FormControl<string>(aujourdhuiIso(), { nonNullable: true, validators: [Validators.required] }),
    motif: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.minLength(MOTIF_MIN)] }),
  });
  elementACloturer: ElementListe | null = null;
  erreurListe: string | null = null;

  readonly aujourdhui = aujourdhuiIso();

  private destroy$ = new Subject<void>();

  constructor(
    private parametres: ParametresService,
    private toastr: ToastrService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.listeChoisie.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.elementACloturer = null;
      this.erreurListe = null;
      this.cdr.markForCheck();
    });
    this.choisirOnglet(this.onglet);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  choisirOnglet(onglet: Onglet): void {
    this.onglet = onglet;
    this.fermerPanneau();
    if (onglet === 'listes') {
      this.chargerListes();
    } else {
      this.chargerModule(onglet);
    }
  }

  // ─── Paramètres d'un module ───────────────────────────────────────────────

  private chargerModule(module: ModuleParametres): void {
    this.chargement = true;
    this.lignes = [];
    this.parametres.catalogue(module).pipe(
      switchMap(definitions => forkJoin({
        definitions: of(definitions),
        valeurs: this.parametres.valeursA(module, this.aujourdhui),
        versions: definitions.length
          ? forkJoin(definitions.map(d => this.parametres.versions(d.cle)))
          : of([] as VersionParametre[][]),
      })),
      finalize(() => { this.chargement = false; this.cdr.markForCheck(); }),
      takeUntil(this.destroy$),
    ).subscribe({
      next: ({ definitions, valeurs, versions }) => {
        this.lignes = definitions.map((definition, i) => ({
          definition,
          valeur: valeurs[definition.cle],
          futures: versions[i].filter(v => v.statut === 'FUTURE'),
          historique: [...versions[i]].reverse(),
          ouvert: false,
        }));
      },
      error: () => this.toastr.error('Impossible de charger les paramètres de ce module.'),
    });
  }

  ouvrirProgrammation(definition: DefinitionParametre): void {
    this.panneauVersion = null;
    this.panneauDefinition = definition;
  }

  ouvrirAnnulation(definition: DefinitionParametre, version: VersionParametre): void {
    this.panneauVersion = version;
    this.panneauDefinition = definition;
  }

  fermerPanneau(): void {
    this.panneauDefinition = null;
    this.panneauVersion = null;
  }

  surEnregistrement(version: VersionParametre): void {
    this.toastr.success(version.statut === 'ANNULEE'
      ? 'Valeur programmée annulée.'
      : `Nouvelle valeur programmée au ${this.dateFr(version.dateEffet)}.`);
    this.fermerPanneau();
    if (this.onglet !== 'listes') this.chargerModule(this.onglet);
  }

  /** Valeur lisible : unité, durée en clair, oui/non ; un composite renvoie à son écran. */
  formater(definition: DefinitionParametre, valeur: unknown): string {
    if (valeur === null || valeur === undefined || valeur === '') return '—';
    switch (definition.type) {
      case 'DUREE': return dureeEnTexte(valeur);
      case 'BOOLEEN': return valeur ? 'Oui' : 'Non';
      case 'BAREME': return Array.isArray(valeur) ? `${valeur.length} tranche(s)` : '—';
      case 'JSON': return 'Valeur composée';
      case 'ENTIER':
      case 'DECIMAL': {
        const n = Number(valeur).toLocaleString('fr-FR', { maximumFractionDigits: 6 });
        return definition.unite ? `${n} ${definition.unite}` : n;
      }
      default: return String(valeur);
    }
  }

  dateFr(iso: string | null): string {
    if (!iso) return '';
    const [a, m, j] = iso.substring(0, 10).split('-');
    return `${j}/${m}/${a}`;
  }

  basculerHistorique(ligne: LigneParametre): void {
    ligne.ouvert = !ligne.ouvert;
  }

  // ─── Listes de choix ──────────────────────────────────────────────────────

  get listeCourante(): ListeChoix | undefined {
    return this.listes.find(l => l.id === this.listeChoisie.value);
  }

  private chargerListes(selection?: string): void {
    this.chargement = true;
    forkJoin([this.parametres.listes('entreprise'), this.parametres.listes('stock')]).pipe(
      finalize(() => { this.chargement = false; this.cdr.markForCheck(); }),
      takeUntil(this.destroy$),
    ).subscribe({
      next: ([entreprise, stock]) => {
        this.listes = [...entreprise, ...stock];
        const choix = selection ?? this.listeChoisie.value;
        this.listeChoisie.setValue(this.listes.some(l => l.id === choix) ? choix : (this.listes[0]?.id ?? ''));
      },
      error: () => this.toastr.error('Impossible de charger les listes de choix.'),
    });
  }

  ajouterElement(): void {
    this.ajout.markAllAsTouched();
    const liste = this.listeCourante;
    if (!liste || this.ajout.invalid) return;
    const v = this.ajout.getRawValue();
    if (v.dateDebut < this.aujourdhui) {
      this.erreurListe = 'La date de début ne peut pas être passée.';
      return;
    }
    this.erreurListe = null;
    this.parametres.ajouterElement(liste.id, {
      code: v.code.trim().toUpperCase(),
      libelle: v.libelle.trim(),
      ordre: v.ordre,
      dateDebut: v.dateDebut,
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: e => {
        this.toastr.success(`« ${e.libelle} » ajouté à la liste.`);
        this.ajout.reset({ code: '', libelle: '', ordre: null, dateDebut: this.aujourdhui });
        this.chargerListes(liste.id);
      },
      error: (e: HttpErrorResponse) => this.afficherErreurListe(e),
    });
  }

  demanderCloture(element: ElementListe): void {
    this.elementACloturer = element;
    this.erreurListe = null;
    this.cloture.reset({ dateFin: this.aujourdhui, motif: '' });
  }

  confirmerCloture(): void {
    this.cloture.markAllAsTouched();
    const element = this.elementACloturer;
    if (!element || this.cloture.invalid) return;
    const v = this.cloture.getRawValue();
    this.parametres.cloturerElement(element.id, v.dateFin, v.motif.trim())
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: () => {
          this.toastr.success(`« ${element.libelle} » clôturé au ${this.dateFr(v.dateFin)}.`);
          this.elementACloturer = null;
          this.chargerListes(element.liste);
        },
        error: (e: HttpErrorResponse) => this.afficherErreurListe(e),
      });
  }

  private afficherErreurListe(e: HttpErrorResponse): void {
    const corps = e.error as { error?: string; message?: string } | null;
    this.erreurListe = corps?.error === 'DOUBLON'
      ? 'Ce code existe déjà dans la liste.'
      : (corps?.message ?? "L'enregistrement a échoué.");
    this.cdr.markForCheck();
  }

  trackByCle(_: number, l: LigneParametre): string { return l.definition.cle; }
  trackById(_: number, x: { id: string }): string { return x.id; }
}
