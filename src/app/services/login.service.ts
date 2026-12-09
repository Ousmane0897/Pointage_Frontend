import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { DroitsService } from './droits.service';

/** Réponse de `POST /api/login` et de `POST /api/login/rafraichir`. */
export interface ReponseConnexion {
  token: string;
  mustChangePassword?: boolean;
}

/**
 * Session (lot 1 / 1g, CDC §14) :
 * - **jeton d'accès court gardé en mémoire**, jamais dans le `localStorage` ;
 * - **jeton de rafraîchissement** dans le cookie HttpOnly `pointic_rt` (illisible en JavaScript),
 *   posé par le serveur, envoyé seulement à `/api/login/**` (`withCredentials`) ;
 * - au démarrage et sur un 401, `rafraichir()` obtient un nouveau jeton d'accès ; plusieurs
 *   appels simultanés partagent la même requête (le serveur tolère aussi plusieurs onglets :
 *   période de grâce de 30 s) ;
 * - les droits viennent de `GET /api/moi/droits` ({@link DroitsService}), jamais du jeton.
 */
@Injectable({ providedIn: 'root' })
export class LoginService {

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly droits = inject(DroitsService);

  private readonly baseUrl = environment.apiUrl;
  private jeton: string | null = null;
  private doitChangerMotDePasse = false;
  private rafraichissement$: Observable<string | null> | null = null;

  /** Connexion : jeton en mémoire, cookie posé par le serveur, puis lecture des droits. */
  login(email: string, password: string): Observable<ReponseConnexion> {
    return this.http.post<ReponseConnexion>(`${this.baseUrl}/login`, { email, password }, { withCredentials: true }).pipe(
      tap(r => this.ouvrir(r)),
      switchMap(r => this.droits.charger().pipe(map(() => r))),
    );
  }

  /**
   * Nouveau jeton d'accès depuis le cookie. `null` si la session est terminée (cookie absent,
   * expiré, révoqué ou inactivité dépassée). Ne lève jamais d'erreur.
   */
  rafraichir(): Observable<string | null> {
    if (!this.rafraichissement$) {
      this.rafraichissement$ = this.http
        .post<ReponseConnexion>(`${this.baseUrl}/login/rafraichir`, {}, { withCredentials: true })
        .pipe(
          tap(r => this.ouvrir(r)),
          map(r => r.token),
          catchError(() => {
            this.fermer();
            return of(null);
          }),
          finalize(() => (this.rafraichissement$ = null)),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
    }
    return this.rafraichissement$;
  }

  /**
   * Reprise de session au chargement de l'application (rechargement de page, nouvel onglet) :
   * rafraîchit le jeton puis lit les droits. Ne lève jamais d'erreur.
   */
  reprendreSession(): Observable<boolean> {
    return this.rafraichir().pipe(
      switchMap(jeton => (jeton ? this.droits.charger().pipe(map(d => d !== null)) : of(false))),
    );
  }

  /** Déconnexion : révocation côté serveur (cookie effacé), oubli du jeton et des droits. */
  deconnecter(versAccueil = true): void {
    this.http.post(`${this.baseUrl}/login/deconnexion`, {}, { withCredentials: true })
      .pipe(catchError(() => of(null)))
      .subscribe();
    this.fermer();
    if (versAccueil) {
      this.router.navigateByUrl('/');
    }
  }

  /** Oublie la session côté navigateur, sans appel serveur (session déjà refusée par le serveur). */
  fermer(): void {
    this.jeton = null;
    this.doitChangerMotDePasse = false;
    this.droits.vider();
  }

  changePassword(oldPassword: string, newPassword: string, confirmPassword: string) {
    return this.http
      .post<{ message: string; token?: string }>(`${this.baseUrl}/login/change-password`,
        { email: this.getUserEmail(), oldPassword, newPassword, confirmPassword })
      .pipe(tap(r => {
        if (r.token) {
          this.jeton = r.token;
        }
        this.doitChangerMotDePasse = false;
      }), switchMap(r => this.droits.charger().pipe(map(() => r))));
  }

  getToken(): string | null {
    return this.jeton;
  }

  /** Session ouverte : un jeton d'accès en mémoire (sa validité est vérifiée par le serveur). */
  isLoggedIn(): boolean {
    return this.jeton !== null;
  }

  getMustChangePassword(): boolean {
    return this.doitChangerMotDePasse || this.droits.compte?.mustChangePassword === true;
  }

  getUserEmail(): string | null {
    return this.droits.email();
  }

  getFirstNameLastName(): string | null {
    return this.droits.nomComplet();
  }

  private ouvrir(r: ReponseConnexion): void {
    this.jeton = r.token;
    this.doitChangerMotDePasse = r.mustChangePassword === true;
  }
}
