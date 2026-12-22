import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CategorieProfessionnelle,
  FiltreGrilleSalariale,
  VersionGrilleRequest,
} from '../models/grille-salariale.model';

/**
 * Grille des salaires (lot 1 / 1f) : catégories professionnelles, rémunération en versions datées,
 * désactivation motivée (plus de suppression ni de PATCH /actif, routes absentes du serveur).
 */
@Injectable({ providedIn: 'root' })
export class GrilleSalarialeService {

  private baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  lister(filtres?: FiltreGrilleSalariale): Observable<CategorieProfessionnelle[]> {
    let params = new HttpParams();
    if (filtres?.q) params = params.set('q', filtres.q);
    if (filtres?.regimeIpres) params = params.set('regimeIpres', filtres.regimeIpres);
    if (filtres?.actif !== undefined) params = params.set('actif', String(filtres.actif));

    return this.http.get<CategorieProfessionnelle[]>(
      `${this.baseUrl}/paie/grille-salariale`,
      { params },
    );
  }

  getById(id: string): Observable<CategorieProfessionnelle> {
    return this.http.get<CategorieProfessionnelle>(
      `${this.baseUrl}/paie/grille-salariale/${id}`,
    );
  }

  creer(categorie: CategorieProfessionnelle): Observable<CategorieProfessionnelle> {
    return this.http.post<CategorieProfessionnelle>(
      `${this.baseUrl}/paie/grille-salariale`,
      categorie,
    );
  }

  modifier(id: string, categorie: CategorieProfessionnelle): Observable<CategorieProfessionnelle> {
    return this.http.put<CategorieProfessionnelle>(
      `${this.baseUrl}/paie/grille-salariale/${id}`,
      categorie,
    );
  }

  /** Programme une version datée de la rémunération (SAISIE ; montants sous SALAIRES). */
  programmerVersion(id: string, requete: VersionGrilleRequest): Observable<CategorieProfessionnelle> {
    return this.http.post<CategorieProfessionnelle>(`${this.baseUrl}/paie/grille-salariale/${id}/versions`, requete);
  }

  /** Annule une version future (VALIDATION) ; une version en vigueur ne s'annule pas (409). */
  annulerVersion(id: string, numero: number, motif: string): Observable<CategorieProfessionnelle> {
    return this.http.post<CategorieProfessionnelle>(
      `${this.baseUrl}/paie/grille-salariale/${id}/versions/${numero}/annuler`, { motif });
  }

  /** Désactivation motivée (TOUT) ; refusée (409 `GRILLE_UTILISEE`) si des employés actifs y sont rattachés. */
  desactiver(id: string, motif: string): Observable<CategorieProfessionnelle> {
    return this.http.post<CategorieProfessionnelle>(`${this.baseUrl}/paie/grille-salariale/${id}/desactiver`, { motif });
  }

  reactiver(id: string): Observable<CategorieProfessionnelle> {
    return this.http.post<CategorieProfessionnelle>(`${this.baseUrl}/paie/grille-salariale/${id}/reactiver`, {});
  }
}
