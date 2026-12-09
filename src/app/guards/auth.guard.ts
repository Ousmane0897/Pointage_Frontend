import { Injectable } from '@angular/core';
import { CanActivate, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { LoginService } from '../services/login.service';

/**
 * Accès aux écrans connectés. La session est reprise au démarrage de l'application (cookie de
 * rafraîchissement, `provideAppInitializer`) avant toute navigation : un jeton absent ici veut
 * dire « pas de session ». Première connexion : passage obligé par le changement de mot de passe.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {

  constructor(private loginService: LoginService, private router: Router) {}

  canActivate(_route: unknown, state: RouterStateSnapshot): boolean | UrlTree {
    const url = state.url;
    if (url === '/super-admin-login') {
      return true;
    }
    if (!this.loginService.isLoggedIn()) {
      return this.router.createUrlTree(['/super-admin-login']);
    }
    if (this.loginService.getMustChangePassword() && url !== '/change-password') {
      return this.router.createUrlTree(['/change-password']);
    }
    return true;
  }
}
