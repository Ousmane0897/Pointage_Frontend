import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { EtapeDeuxiemeFacteurDto } from '../api/models/etape-deuxieme-facteur-dto';
import { LoginControllerService } from '../api/services/login-controller.service';
import { DroitsService } from './droits.service';

/** Réponse de `POST /api/login` (200), de `/login/deuxieme-facteur` et de `/login/rafraichir`. */
export interface ReponseConnexion {
  token: string;
  mustChangePassword?: boolean;
}

/**
 * Étape du second facteur (lot 1 / 1k) : `POST /api/login` répond **202** sans jeton quand le
 * compte exige la double authentification ; le code part par SMS au numéro du compte. Type nommé
 * du contrat (`EtapeDeuxiemeFacteurDto`, client généré) : `defi` opaque à renvoyer avec le code,
 * `delaiRenvoiSecondes` = délai daté avant un renvoi (le serveur reste juge : 429).
 */
export type EtapeDeuxiemeFacteur = EtapeDeuxiemeFacteurDto;

export type ResultatConnexion = ReponseConnexion | EtapeDeuxiemeFacteur;

export function estEtapeDeuxiemeFacteur(r: ResultatConnexion | null | undefined): r is EtapeDeuxiemeFacteur {
  return !!r && (r as EtapeDeuxiemeFacteur).deuxiemeFacteurRequis === true;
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
  private readonly api = inject(LoginControllerService);

  private readonly baseUrl = environment.apiUrl;
  private jeton: string | null = null;
  private doitChangerMotDePasse = false;
  private rafraichissement$: Observable<string | null> | null = null;

  /**
   * Connexion (client généré ; le cookie est ajouté par l'intercepteur) : 200 = jeton en mémoire,
   * cookie posé par le serveur, puis lecture des droits ; 202 = étape du second facteur, rien
   * n'est ouvert (lot 1 / 1k).
   */
  login(email: string, password: string): Observable<ResultatConnexion> {
    return this.api.login$Response({ body: { email, password } }).pipe(
      // Le client généré type la réponse 200 ; le 202 porte l'étape typée du contrat.
      map(r => (r.status === 202 ? (r.body as unknown as EtapeDeuxiemeFacteurDto) : (r.body as unknown as ReponseConnexion))),
      switchMap(r => (estEtapeDeuxiemeFacteur(r) ? of(r) : this.ouvrirSession(r))),
    );
  }

  /** Code reçu par SMS : ouvre la session comme une connexion réussie (lot 1 / 1k). */
  verifierCode(defi: string, code: string): Observable<ReponseConnexion> {
    return this.api.verifierDeuxiemeFacteur({ body: { defi, code } }).pipe(
      switchMap(r => this.ouvrirSession(r as unknown as ReponseConnexion)),
    );
  }

  /** Nouveau code pour la même étape (le précédent n'est plus valable) ; 429 au-delà des limites. */
  renvoyerCode(defi: string): Observable<EtapeDeuxiemeFacteur> {
    return this.api.renvoyerDeuxiemeFacteur({ body: { defi } });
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

  private ouvrirSession(r: ReponseConnexion): Observable<ReponseConnexion> {
    this.ouvrir(r);
    return this.droits.charger().pipe(map(() => r));
  }

  private ouvrir(r: ReponseConnexion): void {
    this.jeton = r.token;
    this.doitChangerMotDePasse = r.mustChangePassword === true;
  }
}
