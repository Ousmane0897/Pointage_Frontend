import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';

import { ProfilsService } from '../../../api/services/profils.service';
import { ProfilDto } from '../../../api/models/profil-dto';
import { RubriqueDto } from '../../../api/models/rubrique-dto';
import { SensibleDto } from '../../../api/models/sensible-dto';
import { SousRubriqueDto } from '../../../api/models/sous-rubrique-dto';
import { DroitSensible, DroitsService, NIVEAUX, NiveauDroit } from '../../../services/droits.service';
import { messageErreurServeur } from '../message-erreur';

/** Profil en cours d'édition (nouveau si `id` absent). */
interface ProfilEdite {
  id?: string;
  version?: number;
  code: string;
  libelle: string;
  description: string;
  nature: 'METIER' | 'TECHNIQUE';
  doubleAuthentification: boolean;
  /** Sous-rubrique absente = AUCUN. */
  droits: Partial<Record<string, NiveauDroit>>;
  sensibles: Set<DroitSensible>;
}

/**
 * Paramètres et accès › Profils et droits (lot 1 / 1g, CDC §13.1).
 *
 * - **Matrice** profil × rubrique : un niveau choisi pour une rubrique s'applique à toutes ses
 *   sous-rubriques ; « Détail n/N » signale une rubrique dont les sous-rubriques n'ont pas
 *   toutes le même niveau (n = sous-rubriques ouvertes) ; le détail se règle rubrique dépliée.
 * - Sous-rubriques « lecture pure » : AUCUN ou LECTURE seulement. Sous-rubriques calculées
 *   (congés : mes demandes, validation) : absentes du catalogue réglable.
 * - **Droits sensibles** cochés un par un, jamais par défaut.
 * - **Aperçu du menu** que voit le profil.
 *
 * Le serveur tranche (403 `RESERVE_DIRECTION` pour DIRECTION, ADMIN ou un droit sensible,
 * 403 `AUTO_MODIFICATION` pour un profil que l'on porte, 409 `CONFLIT_VERSION`).
 */
@Component({
  selector: 'app-profils',
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './profils.component.html',
})
export class ProfilsComponent implements OnInit {

  private readonly api = inject(ProfilsService);
  private readonly droits = inject(DroitsService);
  private readonly toastr = inject(ToastrService);

  readonly NIVEAUX = NIVEAUX;
  readonly NIVEAUX_LECTURE: readonly NiveauDroit[] = ['AUCUN', 'LECTURE'];
  readonly LIBELLES: Record<NiveauDroit, string> = {
    AUCUN: 'Aucun', LECTURE: 'Lecture', SAISIE: 'Saisie', VALIDATION: 'Validation', TOUT: 'Tout',
  };

  profils: ProfilDto[] = [];
  rubriques: RubriqueDto[] = [];
  sensibles: SensibleDto[] = [];
  chargement = false;
  erreur: string | null = null;

  readonly peutSaisir = this.droits.peut('parametres.profils', 'SAISIE');

  edite: ProfilEdite | null = null;
  deplie = new Set<string>();
  envoi = false;
  desactivation: { profil: ProfilDto } | null = null;

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    forkJoin({ profils: this.api.listerProfils(), catalogue: this.api.catalogueDroits() }).subscribe({
      next: r => {
        this.profils = r.profils;
        this.rubriques = (r.catalogue.rubriques ?? []).map(rb => ({
          ...rb,
          sousRubriques: (rb.sousRubriques ?? []).filter(s => !!s.cle),
        }));
        this.sensibles = r.catalogue.droitsSensibles ?? [];
        this.chargement = false;
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = messageErreurServeur(e, 'Chargement des profils impossible.');
        this.chargement = false;
      },
    });
  }

  // ─── Résumé par rubrique (liste et matrice) ─────────────────────────────────

  /** Niveau commun d'une rubrique, ou `null` si ses sous-rubriques diffèrent. */
  niveauRubrique(droits: Record<string, NiveauDroit | undefined> | undefined, rb: RubriqueDto): NiveauDroit | null {
    const niveaux = new Set((rb.sousRubriques ?? []).map(s => this.niveauLimite(s, droits?.[s.cle!] ?? 'AUCUN')));
    return niveaux.size === 1 ? [...niveaux][0] : null;
  }

  /** « n/N » : sous-rubriques ouvertes sur le total. */
  detailRubrique(droits: Record<string, NiveauDroit | undefined> | undefined, rb: RubriqueDto): string {
    const total = rb.sousRubriques?.length ?? 0;
    const ouvertes = (rb.sousRubriques ?? []).filter(s => (droits?.[s.cle!] ?? 'AUCUN') !== 'AUCUN').length;
    return `${ouvertes}/${total}`;
  }

  libelleRubrique(droits: Record<string, NiveauDroit | undefined> | undefined, rb: RubriqueDto): string {
    const n = this.niveauRubrique(droits, rb);
    return n ? this.LIBELLES[n] : `Détail ${this.detailRubrique(droits, rb)}`;
  }

  // ─── Édition ────────────────────────────────────────────────────────────────

  nouveau(): void {
    this.erreur = null;
    this.deplie.clear();
    this.edite = {
      code: '', libelle: '', description: '', nature: 'METIER', doubleAuthentification: false,
      droits: {}, sensibles: new Set(),
    };
  }

  modifier(p: ProfilDto): void {
    this.erreur = null;
    this.deplie.clear();
    this.edite = {
      id: p.id,
      version: p.version,
      code: p.code ?? '',
      libelle: p.libelle ?? '',
      description: p.description ?? '',
      nature: p.nature ?? 'METIER',
      doubleAuthentification: !!p.doubleAuthentification,
      droits: { ...(p.droits as Record<string, NiveauDroit>) },
      sensibles: new Set((p.droitsSensibles ?? []) as DroitSensible[]),
    };
  }

  /** Niveau choisi dans la matrice : appliqué à toutes les sous-rubriques de la rubrique. */
  appliquerRubrique(rb: RubriqueDto, niveau: string): void {
    if (!this.edite || !niveau) return;
    for (const s of rb.sousRubriques ?? []) {
      this.edite.droits[s.cle!] = this.niveauLimite(s, niveau as NiveauDroit);
    }
  }

  fixer(s: SousRubriqueDto, niveau: NiveauDroit): void {
    if (this.edite) this.edite.droits[s.cle!] = niveau;
  }

  niveauxDe(s: SousRubriqueDto): readonly NiveauDroit[] {
    return s.lecturePure ? this.NIVEAUX_LECTURE : this.NIVEAUX;
  }

  basculerDeplie(code: string | undefined): void {
    if (!code) return;
    if (this.deplie.has(code)) this.deplie.delete(code); else this.deplie.add(code);
  }

  basculerSensible(code: string | undefined): void {
    if (!this.edite || !code) return;
    const c = code as DroitSensible;
    if (this.edite.sensibles.has(c)) this.edite.sensibles.delete(c); else this.edite.sensibles.add(c);
  }

  /** Aperçu du menu : rubriques et sous-rubriques ouvertes (niveau ≠ AUCUN). */
  apercu(): { rubrique: string; entrees: string[] }[] {
    if (!this.edite) return [];
    const d = this.edite.droits;
    return this.rubriques
      .map(rb => ({
        rubrique: rb.libelle ?? rb.code ?? '',
        entrees: (rb.sousRubriques ?? [])
          .filter(s => (d[s.cle!] ?? 'AUCUN') !== 'AUCUN')
          .map(s => `${s.libelle} (${this.LIBELLES[d[s.cle!] ?? 'AUCUN']})`),
      }))
      .filter(x => x.entrees.length > 0);
  }

  enregistrer(): void {
    const e = this.edite;
    if (!e || !e.libelle.trim() || this.envoi) return;
    const droits: Record<string, NiveauDroit> = {};
    Object.entries(e.droits).forEach(([k, v]) => { if (v && v !== 'AUCUN') droits[k] = v; });
    const body = {
      code: e.code.trim() || undefined,
      libelle: e.libelle.trim(),
      description: e.description.trim() || undefined,
      nature: e.nature,
      doubleAuthentification: e.doubleAuthentification,
      droits,
      droitsSensibles: [...e.sensibles],
      version: e.version,
    };
    this.envoi = true;
    this.erreur = null;
    const appel = e.id ? this.api.modifierProfil({ id: e.id, body }) : this.api.creerProfil({ body });
    appel.subscribe({
      next: () => {
        this.envoi = false;
        this.edite = null;
        this.toastr.success('Profil enregistré.', 'Profils');
        this.charger();
      },
      error: (err: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(err, 'Enregistrement du profil impossible.');
      },
    });
  }

  ouvrirDesactivation(p: ProfilDto): void {
    this.erreur = null;
    this.desactivation = { profil: p };
  }

  /** Le serveur désactive sans motif (la désactivation est tracée au journal des accès). */
  desactiver(): void {
    const d = this.desactivation;
    if (!d?.profil.id || this.envoi) return;
    this.envoi = true;
    this.api.desactiverProfil({ id: d.profil.id }).subscribe({
      next: () => {
        this.envoi = false;
        this.desactivation = null;
        this.toastr.success('Profil désactivé.', 'Profils');
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(e, 'Désactivation impossible.');
      },
    });
  }

  reactiver(p: ProfilDto): void {
    if (!p.id || this.envoi) return;
    this.envoi = true;
    this.api.reactiverProfil({ id: p.id }).subscribe({
      next: () => {
        this.envoi = false;
        this.toastr.success('Profil réactivé.', 'Profils');
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreur = messageErreurServeur(e, 'Réactivation impossible.');
      },
    });
  }

  private niveauLimite(s: SousRubriqueDto, n: NiveauDroit): NiveauDroit {
    return s.lecturePure && n !== 'AUCUN' ? 'LECTURE' : n;
  }
}
