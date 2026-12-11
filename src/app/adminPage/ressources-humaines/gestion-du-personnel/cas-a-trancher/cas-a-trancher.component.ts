import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';

import { RapprochementsService } from '../../../../api/services/rapprochements.service';
import { ReferentielsService } from '../../../../api/services/referentiels.service';
import { RapprochementFicheDto } from '../../../../api/models/rapprochement-fiche-dto';
import { DecisionRapprochementFicheRequest } from '../../../../api/models/decision-rapprochement-fiche-request';
import { IdentiteEmployeDto } from '../../../../api/models/identite-employe-dto';
import { SiteReferenceDto } from '../../../../api/models/site-reference-dto';
import { DroitsService } from '../../../../services/droits.service';
import { messageErreurServeur } from '../../../parametres/message-erreur';

type Statut = 'A_TRAITER' | 'TRAITE';
type Nature = 'FICHE_LEGACY' | 'DOUBLON_FICHE' | 'SITE_LIBELLE';
export type ActionFiche = DecisionRapprochementFicheRequest['action'];

export const LIBELLES_NATURE: Record<Nature, string> = {
  DOUBLON_FICHE: 'Doublons probables',
  FICHE_LEGACY: 'Anciennes fiches',
  SITE_LIBELLE: 'Libellés de site',
};

export const LIBELLES_MOTIF_FICHE: Record<string, string> = {
  TELEPHONE_EN_DOUBLE: 'Même téléphone sur plusieurs fiches',
  DOUBLON_MATRICULE: 'Même matricule',
  DOUBLON_AGENT_ID: 'Même code de pointage',
  DOUBLON_NOM_NAISSANCE: 'Même nom et même date de naissance',
  AGENTID_NOM_DIVERGENT: 'Même code de pointage, nom différent',
  MATRICULE_NOM_DIVERGENT: 'Même matricule, nom différent',
  CONFLIT_CHAMP: 'Une information contredit la fiche',
  RAPPROCHEMENT_FAIBLE: 'Rapprochement par téléphone ou e-mail seulement',
  ORPHELIN: 'Aucune fiche correspondante',
  SITE_INCONNU: 'Aucun site ne porte ce libellé',
  SITE_AMBIGU: 'Plusieurs sites portent ce libellé',
};

export const LIBELLES_ACTION_FICHE: Record<ActionFiche, string> = {
  LIER: 'Relier',
  CREER: 'Créer une fiche',
  IGNORER: 'Ignorer',
  DISTINCTS: 'Personnes distinctes',
  MEME_PERSONNE: 'Même personne (sans fusion)',
};

/**
 * Actions permises par nature et motif : les mêmes règles que le serveur
 * (`RapprochementFichesService.controlerAction`), qui reste seul juge.
 */
export function actionsPermises(c: RapprochementFicheDto): ActionFiche[] {
  switch (c.nature) {
    case 'FICHE_LEGACY': return ['LIER', 'CREER', 'IGNORER'];
    case 'SITE_LIBELLE': return ['LIER', 'IGNORER'];
    case 'DOUBLON_FICHE': return c.motif === 'TELEPHONE_EN_DOUBLE' ? ['LIER', 'IGNORER'] : ['DISTINCTS', 'MEME_PERSONNE'];
    default: return [];
  }
}

/** L'action désigne-t-elle une cible (fiche ou site) ? */
export function cibleRequise(c: RapprochementFicheDto, a: ActionFiche): boolean {
  return a === 'LIER' || (c.nature === 'DOUBLON_FICHE' && a === 'MEME_PERSONNE');
}

/**
 * Personnel › Cas à trancher (lot 1 / 1d) : ce que les migrations n'ont pas pu décider seules,
 * jamais fusionné automatiquement. Doublons probables (déclarés distincts ou même personne, sans
 * fusion ; un téléphone en double est rendu à une fiche), anciennes fiches (reliées, recréées ou
 * ignorées), libellés de site des affectations (rattachés à un site). Lecture : `rh.dossierEmploye` ;
 * décision : VALIDATION. Une fiche reliée à un compte DIRECTION ou ADMIN est réservée à la Direction :
 * le serveur refuse, et son message est affiché tel quel.
 */
@Component({
  selector: 'app-cas-a-trancher',
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './cas-a-trancher.component.html',
})
export class CasATrancherComponent implements OnInit {

  private readonly api = inject(RapprochementsService);
  private readonly referentiels = inject(ReferentielsService);
  private readonly droits = inject(DroitsService);
  private readonly toastr = inject(ToastrService);

  readonly MOTIF_MIN = 10;
  readonly NATURES: Nature[] = ['DOUBLON_FICHE', 'FICHE_LEGACY', 'SITE_LIBELLE'];
  readonly LIBELLES_NATURE = LIBELLES_NATURE;
  readonly LIBELLES_ACTION = LIBELLES_ACTION_FICHE;
  readonly peutDecider = this.droits.peut('rh.dossierEmploye', 'VALIDATION');

  nature: Nature = 'DOUBLON_FICHE';
  statut: Statut = 'A_TRAITER';
  cas: RapprochementFicheDto[] = [];
  chargement = false;
  erreur: string | null = null;

  courant: RapprochementFicheDto | null = null;
  decision: { action: ActionFiche; cibleId: string; motif: string } = { action: 'IGNORER', cibleId: '', motif: '' };
  /** Fiche legacy : recherche d'une autre fiche que les candidates. */
  recherche = '';
  resultats: IdentiteEmployeDto[] = [];
  /** Libellé de site : sites actifs du référentiel. */
  sites: SiteReferenceDto[] = [];
  envoi = false;
  erreurDecision: string | null = null;

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.api.listerRapprochementsFiches({ statut: this.statut, nature: this.nature }).subscribe({
      next: c => { this.cas = c; this.chargement = false; },
      error: (e: HttpErrorResponse) => {
        this.erreur = messageErreurServeur(e, 'Chargement des cas impossible.');
        this.chargement = false;
      },
    });
  }

  choisir(nature: Nature, statut: Statut = this.statut): void {
    this.nature = nature;
    this.statut = statut;
    this.courant = null;
    this.charger();
  }

  motif(c: RapprochementFicheDto): string {
    return c.motif ? LIBELLES_MOTIF_FICHE[c.motif] ?? c.motif : '—';
  }

  /** Ce qui est en cause : ancienne fiche (nom, matricule), libellé de site, ou rien (doublon). */
  objet(c: RapprochementFicheDto): string {
    const o = c.objet;
    if (!o) return '';
    if (o.libelle) return `« ${o.libelle} »`;
    return [[o.prenom, o.nom].filter(Boolean).join(' '), o.matricule, o.agentId ? `code ${o.agentId}` : null]
      .filter(Boolean).join(' · ');
  }

  actions(c: RapprochementFicheDto): ActionFiche[] {
    return actionsPermises(c);
  }

  cibleRequise(): boolean {
    return !!this.courant && cibleRequise(this.courant, this.decision.action);
  }

  ouvrir(c: RapprochementFicheDto): void {
    this.courant = c;
    const actions = actionsPermises(c);
    this.decision = { action: actions[0] ?? 'IGNORER', cibleId: '', motif: '' };
    this.recherche = '';
    this.resultats = [];
    this.erreurDecision = null;
    if (c.nature === 'SITE_LIBELLE') {
      this.referentiels.rechercherSitesReferentiel({ actif: true, size: 200 }).subscribe({
        next: p => (this.sites = p.content ?? []),
        error: () => (this.sites = []),
      });
    }
  }

  fermer(): void {
    this.courant = null;
  }

  rechercherFiche(): void {
    const q = this.recherche.trim();
    if (q.length < 2) { this.resultats = []; return; }
    this.referentiels.rechercherEmployesReferentiel({ q, page: 0, size: 20 }).subscribe({
      next: p => (this.resultats = p.content ?? []),
      error: () => (this.resultats = []),
    });
  }

  decisionValide(): boolean {
    if (this.decision.motif.trim().length < this.MOTIF_MIN) return false;
    return !this.cibleRequise() || !!this.decision.cibleId;
  }

  decider(): void {
    const c = this.courant;
    if (!c?.id || !this.decisionValide()) return;
    this.envoi = true;
    this.erreurDecision = null;
    this.api.deciderRapprochementFiche({
      id: c.id,
      body: {
        action: this.decision.action,
        cibleId: this.cibleRequise() ? this.decision.cibleId : undefined,
        motif: this.decision.motif.trim(),
        version: c.version,
      },
    }).subscribe({
      next: () => {
        this.envoi = false;
        this.toastr.success('Décision enregistrée.');
        this.courant = null;
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreurDecision = messageErreurServeur(e, 'Décision refusée par le serveur.');
      },
    });
  }

  libelleAction(action: string | undefined): string {
    return action ? (LIBELLES_ACTION_FICHE as Record<string, string>)[action] ?? action : '—';
  }
}
