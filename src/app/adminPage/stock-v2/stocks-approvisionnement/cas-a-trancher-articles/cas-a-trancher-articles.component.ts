import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { LucideAngularModule } from 'lucide-angular';

import { RapprochementsService } from '../../../../api/services/rapprochements.service';
import { RapprochementArticleDto } from '../../../../api/models/rapprochement-article-dto';
import { DecisionRapprochementArticleRequest } from '../../../../api/models/decision-rapprochement-article-request';
import { DroitsService } from '../../../../services/droits.service';
import { FamilleArticle, FamillesArticlesService } from '../../../../services/familles-articles.service';
import { LIBELLES_UNITE, ORDRE_UNITES, libelleFamille } from '../../../../constants/stock.constants';
import { SelecteurArticleComponent } from '../../../../shared/selecteur-article/selecteur-article.component';

type Statut = 'A_TRAITER' | 'TRAITE';
export type NatureArticle = 'ARTICLE_FAMILLE' | 'ARTICLE_LEGACY' | 'ARTICLE_MP' | 'ARTICLE_PHYTO' | 'ARTICLE_MATERIEL';
export type ActionArticle = DecisionRapprochementArticleRequest['action'];

export const RECLASSEMENT_PROPOSE = 'RECLASSEMENT_PROPOSE';
export const UNITE_A_CONFIRMER = 'UNITE_A_CONFIRMER';
export const MOTIF_DECISION_MIN = 10;

export const LIBELLES_NATURE_ARTICLE: Record<NatureArticle, string> = {
  ARTICLE_FAMILLE: 'Familles',
  ARTICLE_LEGACY: 'Ancien catalogue',
  ARTICLE_MP: 'Matières premières',
  ARTICLE_PHYTO: 'Produits phyto',
  ARTICLE_MATERIEL: 'Parc matériel',
};

export const LIBELLES_MOTIF_ARTICLE: Record<string, string> = {
  TYPE_INCONNU: 'Type d’origine inconnu : famille à choisir',
  RECLASSEMENT_PROPOSE: 'Reclassement proposé (non bloquant)',
  ARTICLE_LEGACY_ORPHELIN: 'Aucun article ne correspond',
  ARTICLE_LEGACY_AMBIGU: 'Plusieurs articles possibles',
  UNITE_DIVERGENTE: 'L’article trouvé n’a pas la même unité',
  CONFLIT_CODE: 'Le code est déjà pris par un autre article',
  ARTICLE_AMBIGU: 'Plusieurs articles possibles',
  UNITE_A_CONFIRMER: 'Unité posée par défaut, à confirmer (non bloquant)',
  MATERIEL_A_REGROUPER: 'Unités du parc à relier à un article',
};

export const LIBELLES_ACTION_ARTICLE: Record<ActionArticle, string> = {
  LIER: 'Relier',
  CREER: 'Créer un article',
  IGNORER: 'Ignorer',
  CONFIRMER: 'Confirmer l’unité',
};

/** Familles admises pour l'article à relier, par nature (mêmes règles que le serveur). */
export const FAMILLES_PAR_NATURE: Partial<Record<NatureArticle, string[]>> = {
  ARTICLE_MP: ['MATIERES_PREMIERES', 'EMBALLAGES'],
  ARTICLE_PHYTO: ['CONSOMMABLES'],
  ARTICLE_MATERIEL: ['MATERIEL'],
};

/**
 * Actions permises : les règles de `RapprochementArticlesService.controler`, qui reste seul juge.
 * IGNORER n'est offert ni pour la MP, ni pour le phyto, ni pour le parc (point d'arrêt du 15/12).
 */
export function actionsArticle(c: RapprochementArticleDto): ActionArticle[] {
  switch (c.nature) {
    case 'ARTICLE_FAMILLE': return c.motif === RECLASSEMENT_PROPOSE ? ['LIER', 'IGNORER'] : ['LIER'];
    case 'ARTICLE_LEGACY': return ['LIER', 'CREER', 'IGNORER'];
    case 'ARTICLE_PHYTO': return c.motif === UNITE_A_CONFIRMER ? ['CONFIRMER'] : ['LIER', 'CREER'];
    case 'ARTICLE_MP':
    case 'ARTICLE_MATERIEL': return ['LIER', 'CREER'];
    default: return [];
  }
}

/** Ce que désigne `cibleId` : une famille, une unité, un article, ou rien. */
export function genreCible(c: RapprochementArticleDto, a: ActionArticle): 'FAMILLE' | 'UNITE' | 'ARTICLE' | null {
  if (a === 'CONFIRMER') return 'UNITE';
  if (a !== 'LIER') return null;
  return c.nature === 'ARTICLE_FAMILLE' ? 'FAMILLE' : 'ARTICLE';
}

/**
 * Stock › Cas à trancher du catalogue (lot 1 / 1e) : ce que la reprise des articles n'a pas pu
 * décider seule (famille, ancien catalogue, matières premières, produits phyto, parc matériel).
 * Jamais de rattachement deviné : chaque décision est motivée, tracée, puis appliquée par le
 * serveur en rejouant la migration. Lecture `stock.catalogue` ; décision VALIDATION.
 */
@Component({
  selector: 'app-cas-a-trancher-articles',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, SelecteurArticleComponent],
  templateUrl: './cas-a-trancher-articles.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasATrancherArticlesComponent implements OnInit {

  private readonly api = inject(RapprochementsService);
  private readonly droits = inject(DroitsService);
  private readonly famillesService = inject(FamillesArticlesService);
  private readonly toastr = inject(ToastrService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly MOTIF_MIN = MOTIF_DECISION_MIN;
  readonly NATURES: NatureArticle[] = ['ARTICLE_FAMILLE', 'ARTICLE_LEGACY', 'ARTICLE_MP', 'ARTICLE_PHYTO', 'ARTICLE_MATERIEL'];
  readonly LIBELLES_NATURE = LIBELLES_NATURE_ARTICLE;
  readonly LIBELLES_ACTION = LIBELLES_ACTION_ARTICLE;
  readonly LIBELLES_UNITE = LIBELLES_UNITE;
  readonly UNITES = ORDRE_UNITES;
  readonly libelleFamille = libelleFamille;
  readonly peutDecider = this.droits.peut('stock.catalogue', 'VALIDATION');

  nature: NatureArticle = 'ARTICLE_FAMILLE';
  statut: Statut = 'A_TRAITER';
  cas: RapprochementArticleDto[] = [];
  familles: FamilleArticle[] = [];
  chargement = false;
  erreur: string | null = null;

  courant: RapprochementArticleDto | null = null;
  decision: { action: ActionArticle; cibleId: string; motif: string } = { action: 'LIER', cibleId: '', motif: '' };
  envoi = false;
  erreurDecision: string | null = null;

  ngOnInit(): void {
    this.famillesService.familles().subscribe(f => {
      this.familles = f;
      this.cdr.markForCheck();
    });
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = null;
    this.api.listerRapprochementsArticles({ statut: this.statut, nature: this.nature }).subscribe({
      next: c => {
        this.cas = c;
        this.chargement = false;
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = e.error?.message ?? 'Chargement des cas impossible.';
        this.chargement = false;
        this.cdr.markForCheck();
      },
    });
  }

  choisir(nature: NatureArticle, statut: Statut = this.statut): void {
    this.nature = nature;
    this.statut = statut;
    this.courant = null;
    this.charger();
  }

  motif(c: RapprochementArticleDto): string {
    return c.motif ? LIBELLES_MOTIF_ARTICLE[c.motif] ?? c.motif : '—';
  }

  /** Ce qui est en cause : code, libellé, unité et précision (famille d'origine, homologation…). */
  objet(c: RapprochementArticleDto): string {
    const o = c.objet;
    if (!o) return '';
    return [o.code, o.libelle ? `« ${o.libelle} »` : null, o.unite, o.detail].filter(Boolean).join(' · ');
  }

  actions(c: RapprochementArticleDto): ActionArticle[] {
    return actionsArticle(c);
  }

  genreCible(): 'FAMILLE' | 'UNITE' | 'ARTICLE' | null {
    return this.courant ? genreCible(this.courant, this.decision.action) : null;
  }

  famillesSelecteur(): string[] {
    return (this.courant && FAMILLES_PAR_NATURE[this.courant.nature as NatureArticle]) ?? [];
  }

  ouvrir(c: RapprochementArticleDto): void {
    this.courant = c;
    const action = actionsArticle(c)[0] ?? 'LIER';
    this.decision = { action, cibleId: this.cibleParDefaut(c, action), motif: '' };
    this.erreurDecision = null;
  }

  /** Reclassement : famille proposée ; unité à confirmer : unité actuelle ; sinon rien. */
  private cibleParDefaut(c: RapprochementArticleDto, action: ActionArticle): string {
    if (action === 'CONFIRMER') return c.objet?.unite ?? '';
    if (c.nature === 'ARTICLE_FAMILLE' && c.motif === RECLASSEMENT_PROPOSE) return c.familles?.[0] ?? '';
    return '';
  }

  actionChange(): void {
    if (this.courant) this.decision.cibleId = this.cibleParDefaut(this.courant, this.decision.action);
  }

  fermer(): void {
    this.courant = null;
  }

  decisionValide(): boolean {
    if (this.decision.motif.trim().length < this.MOTIF_MIN) return false;
    return this.genreCible() === null || !!this.decision.cibleId;
  }

  decider(): void {
    const c = this.courant;
    if (!c?.id || !this.decisionValide()) return;
    this.envoi = true;
    this.erreurDecision = null;
    this.api.deciderRapprochementArticle({
      id: c.id,
      body: {
        action: this.decision.action,
        cibleId: this.genreCible() === null ? undefined : this.decision.cibleId,
        motif: this.decision.motif.trim(),
        version: c.version,
      },
    }).subscribe({
      next: () => {
        this.envoi = false;
        this.toastr.success('Décision enregistrée et appliquée.');
        this.courant = null;
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi = false;
        this.erreurDecision = e.error?.message ?? 'Décision refusée par le serveur.';
        this.cdr.markForCheck();
      },
    });
  }

  libelleAction(action: string | undefined): string {
    return action ? (LIBELLES_ACTION_ARTICLE as Record<string, string>)[action] ?? action : '—';
  }
}
