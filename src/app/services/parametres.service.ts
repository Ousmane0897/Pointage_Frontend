import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  DefinitionParametre,
  ElementListe,
  ElementListePayload,
  ListeChoix,
  ModuleParametres,
  ProgrammationParametre,
  ValeursParametres,
  VersionParametre,
} from '../models/parametres.model';

/**
 * Paramètres datés et listes de choix (lot 1 / 1c, D7).
 *
 * Les valeurs en vigueur aujourd'hui sont mises en cache par module (une requête par module et
 * par session) ; toute écriture vide le cache. Lecture : comptes ayant un droit du module ;
 * écriture : super-admin (droit `parametres.seuils` à partir de 1g).
 */
@Injectable({ providedIn: 'root' })
export class ParametresService {

  private readonly baseUrl = `${environment.apiUrl}/parametres`;
  private readonly listesUrl = `${environment.apiUrl}/listes-choix`;
  private readonly cache = new Map<string, Observable<ValeursParametres>>();

  constructor(private http: HttpClient) {}

  /** Valeurs en vigueur aujourd'hui d'un module (mises en cache). */
  valeurs(module: ModuleParametres): Observable<ValeursParametres> {
    let v = this.cache.get(module);
    if (!v) {
      v = this.http.get<ValeursParametres>(`${this.baseUrl}/valeurs`, { params: { module } })
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
      this.cache.set(module, v);
    }
    return v;
  }

  /** Valeurs en vigueur à une date (yyyy-MM-dd), sans cache. */
  valeursA(module: ModuleParametres, date: string): Observable<ValeursParametres> {
    return this.http.get<ValeursParametres>(`${this.baseUrl}/valeurs`, { params: { module, date } });
  }

  catalogue(module: ModuleParametres): Observable<DefinitionParametre[]> {
    return this.http.get<DefinitionParametre[]>(`${this.baseUrl}/catalogue`, { params: { module } });
  }

  versions(cle: string): Observable<VersionParametre[]> {
    return this.http.get<VersionParametre[]>(`${this.baseUrl}/${encodeURIComponent(cle)}/versions`);
  }

  programmer(cle: string, programmation: ProgrammationParametre): Observable<VersionParametre> {
    return this.http.post<VersionParametre>(`${this.baseUrl}/${encodeURIComponent(cle)}/versions`, programmation)
      .pipe(tap(() => this.invalider()));
  }

  annuler(id: string, motif: string): Observable<VersionParametre> {
    return this.http.post<VersionParametre>(`${this.baseUrl}/versions/${encodeURIComponent(id)}/annuler`, { motif })
      .pipe(tap(() => this.invalider()));
  }

  // ─── Listes de choix ──────────────────────────────────────────────────────

  listes(module: ModuleParametres): Observable<ListeChoix[]> {
    return this.http.get<ListeChoix[]>(this.listesUrl, { params: { module } });
  }

  /** Une liste ; avec une date, seulement les éléments proposés ce jour-là. */
  liste(liste: string, date?: string): Observable<ListeChoix> {
    const params = date ? new HttpParams().set('date', date) : new HttpParams();
    return this.http.get<ListeChoix>(`${this.listesUrl}/${encodeURIComponent(liste)}`, { params });
  }

  ajouterElement(liste: string, element: ElementListePayload): Observable<ElementListe> {
    return this.http.post<ElementListe>(`${this.listesUrl}/${encodeURIComponent(liste)}/elements`, element);
  }

  modifierElement(id: string, element: ElementListePayload): Observable<ElementListe> {
    return this.http.put<ElementListe>(`${this.listesUrl}/elements/${encodeURIComponent(id)}`, element);
  }

  cloturerElement(id: string, dateFin: string, motif: string): Observable<ElementListe> {
    return this.http.post<ElementListe>(`${this.listesUrl}/elements/${encodeURIComponent(id)}/cloturer`, { dateFin, motif });
  }

  invalider(): void {
    this.cache.clear();
  }
}

/** Nombre lu dans les valeurs d'un module ; `undefined` si la clé manque ou n'est pas numérique. */
export function nombreParametre(valeurs: ValeursParametres, cle: string): number | undefined {
  const v = valeurs[cle];
  return typeof v === 'number' ? v : undefined;
}

/** Durée ISO 8601 (`P6M`, `P90D`, `P1Y`) en texte français (« 6 mois », « 90 jours », « 1 an »). */
export function dureeEnTexte(iso: unknown): string {
  if (typeof iso !== 'string') return '';
  const m = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(iso);
  if (!m) return iso;
  const morceaux: string[] = [];
  const [, a, mo, s, j] = m;
  if (a) morceaux.push(`${a} ${Number(a) > 1 ? 'ans' : 'an'}`);
  if (mo) morceaux.push(`${mo} mois`);
  if (s) morceaux.push(`${s} semaine${Number(s) > 1 ? 's' : ''}`);
  if (j) morceaux.push(`${j} jour${Number(j) > 1 ? 's' : ''}`);
  return morceaux.join(' ');
}
