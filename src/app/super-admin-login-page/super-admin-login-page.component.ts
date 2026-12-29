import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EtapeDeuxiemeFacteur, LoginService, ReponseConnexion, estEtapeDeuxiemeFacteur } from '../services/login.service';
import { EtapeCodeComponent } from '../shared/connexion/etape-code.component';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-super-admin-login-page',
  imports: [
    FormsModule,
    CommonModule,
    EtapeCodeComponent
  ],
  templateUrl: './super-admin-login-page.component.html',
  styleUrl: './super-admin-login-page.component.scss'
})
export class SuperAdminLoginPageComponent {

  email = '';
  password = '';
  showPassword = false;
  /** Étape du second facteur en cours (lot 1 / 1k), `null` pendant la saisie du mot de passe. */
  etapeCode: EtapeDeuxiemeFacteur | null = null;

  constructor(private router: Router,
    private loginService: LoginService,
    private toastr: ToastrService) { }


  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }


  login() {

    this.loginService.login(this.email, this.password).subscribe({
      next: (res) => {
        if (estEtapeDeuxiemeFacteur(res)) {
          // 202 (lot 1 / 1k) : aucun jeton avant le code reçu par SMS.
          this.etapeCode = res;
          return;
        }
        this.connecte(res);
      },

      error: (err) => {
        const errorMessage = err.error?.message || 'Email ou mot de passe incorrect';
        this.toastr.error(errorMessage, 'Erreur de connexion');
      }
    });
  }

  /** Session ouverte (mot de passe seul, ou après le code) : jeton en mémoire, droits lus. */
  connecte(res: ReponseConnexion) {
    const mustChangePassword = res.mustChangePassword === true;
    this.etapeCode = null;
    if (mustChangePassword) {
      this.toastr.info('Veuillez changer votre mot de passe lors de votre première connexion.', 'Information');
    } else {
      this.toastr.success('Connexion réussie !', 'Bienvenue');
    }
    this.router.navigateByUrl(mustChangePassword ? '/change-password' : '/admin/exploitation-v2/dashboard');
  }

  /** Étape du code terminée (expiré, verrouillé) ou annulée : retour au mot de passe. */
  abandonCode(message: string | null) {
    this.etapeCode = null;
    this.password = '';
    if (message) {
      this.toastr.error(message, 'Erreur de connexion');
    }
  }

}
