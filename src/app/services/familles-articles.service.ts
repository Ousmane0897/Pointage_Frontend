import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';

import { ParametresService } from './parametres.service';
import {
  LIBELLES_FAMILLE,
  LISTE_FAMILLES_ARTICLES,
  ORDRE_FAMILLES,
} from '../constants/stock.constants';

/** Une famille d'article sélectionnable (code + libellé). */
export interface FamilleArticle {
  code: string;
  libelle: string;
}

/**
 * Familles d'article (lot 1 / 1e) : lues dans la liste de choix `stock.famillesArticles`
 * (éléments clôturés ou à venir exclus), une seule fois par session.
 * Repli sur les 6 familles du CDC §8.1 si la liste ne peut être lue.
 */
@Injectable({ providedIn: 'root' })
export class FamillesArticlesService {

  private cache$?: Observable<FamilleArticle[]>;

  constructor(private parametres: ParametresService) {}

  familles(): Observable<FamilleArticle[]> {
    if (!this.cache$) {
      this.cache$ = this.parametres.liste(LISTE_FAMILLES_ARTICLES).pipe(
        map(liste => (liste.elements ?? [])
          .filter(e => e.statut !== 'CLOTURE' && e.statut !== 'A_VENIR')
          .sort((a, b) => a.ordre - b.ordre)
          .map(e => ({ code: e.code, libelle: e.libelle }))),
        map(familles => familles.length > 0 ? familles : FamillesArticlesService.repli()),
        catchError(() => of(FamillesArticlesService.repli())),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.cache$;
  }

  static repli(): FamilleArticle[] {
    return ORDRE_FAMILLES.map(code => ({ code, libelle: LIBELLES_FAMILLE[code] }));
  }
}
