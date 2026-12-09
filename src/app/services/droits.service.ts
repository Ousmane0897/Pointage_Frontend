import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, catchError, map, of, tap } from 'rxjs';

import { MoiService } from '../api/services/moi.service';
import { MoiDroitsDto } from '../api/models/moi-droits-dto';
import { CompteMoi } from '../api/models/compte-moi';

/** Les cinq niveaux, du plus faible au plus fort (backend `NiveauDroit`). */
export const NIVEAUX = ['AUCUN', 'LECTURE', 'SAISIE', 'VALIDATION', 'TOUT'] as const;
export type NiveauDroit = (typeof NIVEAUX)[number];

/** Droits sensibles (backend `DroitSensible`). */
export type DroitSensible = 'SALAIRES' | 'CA_SITES' | 'PRIX_ACHAT' | 'EXPORTER' | 'VALIDER_EN_DERNIER' | 'SANTE';

/** `a` est-il au moins `requis` ? */
export function auMoins(a: NiveauDroit | undefined, requis: NiveauDroit): boolean {
  return NIVEAUX.indexOf(a ?? 'AUCUN') >= NIVEAUX.indexOf(requis) && (a ?? 'AUCUN') !== 'AUCUN';
}

/**
 * Droits du compte connecté (lot 1 / 1g), lus **uniquement** dans `GET /api/moi/droits` :
 * le jeton ne porte plus aucun droit, et plus rien n'est gardé dans le `localStorage`.
 *
 * ⚠ Confort d'affichage : le serveur relit les droits en base à chaque requête et reste seul
 * juge (403 `ACCES_REFUSE`). Ce service masque des menus et des boutons, il ne protège rien.
 *
 * Clés : sous-rubriques du catalogue serveur (`stock.bonsEntree`, `rh.conges`…), ou joker
 * `module.*` = au moins une sous-rubrique du module au niveau demandé (comme `@droits.peut`).
 */
@Injectable({ providedIn: 'root' })
export class DroitsService {

  private readonly moi = inject(MoiService);

  /** Droits courants ; `null` hors session ou avant le premier chargement. */
  readonly droits$ = new BehaviorSubject<MoiDroitsDto | null>(null);

  /** Charge (ou recharge) les droits ; en cas d'échec, la session reste sans droit. */
  charger(): Observable<MoiDroitsDto | null> {
    return this.moi.droits().pipe(
      tap(d => this.droits$.next(d)),
      catchError(() => {
        this.droits$.next(null);
        return of(null);
      }),
    );
  }

  /** Oublie les droits (déconnexion). */
  vider(): void {
    this.droits$.next(null);
  }

  get courant(): MoiDroitsDto | null {
    return this.droits$.value;
  }

  get compte(): CompteMoi | null {
    return this.courant?.compte ?? null;
  }

  /** Niveau d'une sous-rubrique (`AUCUN` si absente). */
  niveau(cle: string): NiveauDroit {
    return (this.courant?.droits?.[cle] as NiveauDroit | undefined) ?? 'AUCUN';
  }

  /**
   * Le compte a-t-il `cle` au moins au niveau demandé (LECTURE par défaut) ?
   * `module.*` : au moins une sous-rubrique du module.
   */
  peut(cle: string, niveau: NiveauDroit = 'LECTURE'): boolean {
    const droits = this.courant?.droits ?? {};
    if (cle.endsWith('.*')) {
      const prefixe = cle.slice(0, -1);
      return Object.entries(droits).some(([k, n]) => k.startsWith(prefixe) && auMoins(n as NiveauDroit, niveau));
    }
    return auMoins(droits[cle] as NiveauDroit | undefined, niveau);
  }

  /** Au moins une des clés au niveau demandé. */
  peutUnParmi(cles: readonly string[], niveau: NiveauDroit = 'LECTURE'): boolean {
    return cles.some(c => this.peut(c, niveau));
  }

  /** Droit sensible (salaires, prix d'achat, CA des sites, export, valider en dernier). */
  sensible(droit: DroitSensible): boolean {
    return !!this.courant?.sensibles?.includes(droit);
  }

  /** E-mail de connexion du compte courant (minuscules), ou `null`. */
  email(): string | null {
    return this.compte?.email?.trim().toLowerCase() ?? null;
  }

  /** Nom affiché (prénom nom). */
  nomComplet(): string | null {
    return this.compte?.nomComplet ?? null;
  }

  /** Libellé des profils portés (« DIRECTION, ADMIN »). */
  libelleProfils(): string {
    return (this.compte?.profils ?? []).join(', ');
  }

  /** Délai d'inactivité avant déconnexion, en minutes (paramètre serveur). */
  inactiviteMinutes(): number {
    return this.courant?.inactiviteMinutes ?? 30;
  }

  /** Observable de commodité : vrai dès que les droits sont chargés. */
  readonly charges$ = this.droits$.pipe(map(d => d !== null));
}
