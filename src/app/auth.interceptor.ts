import { Injectable } from '@angular/core';
import {
  HttpInterceptor,
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpErrorResponse
} from '@angular/common/http';
import { Observable, throwError, EMPTY } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';

import { LoginService } from './services/login.service';

/**
 * Routes de session : jamais de jeton, toujours le cookie, jamais de rafraîchissement en boucle.
 * Le second facteur (1k) en fait partie : un code faux (401) n'est pas une session expirée.
 */
const ROUTE_SESSION = /\/api\/login(\/rafraichir|\/deconnexion|\/deuxieme-facteur(\/renvoyer)?)?(\?|$)/;
/** Le pointage public de l'agent (POST /api/pointages, code PIN) part sans jeton. */
const POINTAGE_PUBLIC = /\/api\/pointages(\?|$)/;

/**
 * Jeton d'accès et session (lot 1 / 1g).
 *
 * - Ajoute `Authorization: Bearer` (jeton gardé en mémoire par {@link LoginService}) à toute
 *   requête `/api/`, sauf la connexion, le rafraîchissement, la déconnexion et le pointage public.
 * - `withCredentials` sur `/api/login/**` : le cookie HttpOnly du jeton de rafraîchissement.
 * - **401** : un seul rafraîchissement, puis la requête est rejouée avec le nouveau jeton ; si le
 *   rafraîchissement échoue, la session est terminée (retour à l'accueil).
 * - **403 `COMPTE_DESACTIVE`** : déconnexion. **403 `ACCES_REFUSE`** : message, la requête échoue.
 */
@Injectable({ providedIn: 'root' })
export class AuthInterceptor implements HttpInterceptor {

  constructor(
    private loginService: LoginService,
    private router: Router,
    private toastr: ToastrService
  ) { }

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!req.url.includes('/api/')) {
      return next.handle(req);
    }
    if (ROUTE_SESSION.test(req.url)) {
      // Connexion, rafraîchissement, déconnexion : cookie seul, jamais de rafraîchissement en boucle.
      return next.handle(req.clone({ withCredentials: true }));
    }
    if (req.method === 'POST' && POINTAGE_PUBLIC.test(req.url)) {
      return next.handle(req);
    }
    // Les autres routes /api/login/** (change-password) gardent le cookie et passent, comme toute
    // route protégée, par le rafraîchissement sur 401 : un jeton expiré pendant la saisie du
    // nouveau mot de passe est renouvelé, la requête rejouée.
    const requete = req.url.includes('/api/login') ? req.clone({ withCredentials: true }) : req;

    return next.handle(this.avecJeton(requete)).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401) {
          return this.loginService.rafraichir().pipe(
            switchMap(jeton => (jeton ? next.handle(this.avecJeton(requete)) : this.sessionTerminee())),
          );
        }
        if (error.status === 403) {
          const code = (error.error as { error?: string } | null)?.error;
          if (code === 'COMPTE_DESACTIVE') {
            this.toastr.error('Votre compte est désactivé. Adressez-vous à votre administrateur.', 'Session fermée');
            this.loginService.fermer();
            this.router.navigateByUrl('/');
            return EMPTY;
          }
          if (code === 'ACCES_REFUSE') {
            this.toastr.warning("Vous n'avez pas le droit de faire cette action.", 'Accès refusé');
          }
        }
        return throwError(() => error);
      })
    );
  }

  private avecJeton(req: HttpRequest<unknown>): HttpRequest<unknown> {
    const jeton = this.loginService.getToken();
    return jeton ? req.clone({ setHeaders: { Authorization: `Bearer ${jeton}` } }) : req;
  }

  private sessionTerminee(): Observable<never> {
    this.toastr.error('Session expirée. Veuillez vous reconnecter.', "Erreur d'authentification");
    this.loginService.fermer();
    this.router.navigateByUrl('/');
    return EMPTY;
  }
}
