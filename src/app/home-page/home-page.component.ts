import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLinkWithHref } from '@angular/router';
import { EtapeDeuxiemeFacteur, LoginService, ReponseConnexion, estEtapeDeuxiemeFacteur } from '../services/login.service';
import { EtapeCodeComponent } from '../shared/connexion/etape-code.component';
import { ToastrService } from 'ngx-toastr';


@Component({
  selector: 'app-home-page',
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    ReactiveFormsModule,
    RouterLinkWithHref,
    EtapeCodeComponent
  ],
  templateUrl: './home-page.component.html',
  styleUrl: './home-page.component.scss'
})
export class HomePageComponent implements OnInit {
  showPassword = false;


  togglePasswordVisibility() {

    this.showPassword = !this.showPassword;
  }

  logoMoved = false;
  showForm = false;
  toastMessage: string | null = null;
  toastTimeout: ReturnType<typeof setTimeout> | null = null;
  prenomNom: string | null = null;
  role: string | null = null;
  poste: string | null = null;


  contactForm: FormGroup;
  /** Étape du second facteur en cours (lot 1 / 1k), `null` pendant la saisie du mot de passe. */
  etapeCode: EtapeDeuxiemeFacteur | null = null;

  constructor(private router: Router, private fb: FormBuilder, private loginService: LoginService
    , private toastr: ToastrService) {
    this.contactForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', Validators.required],
    });
  }

  toggleForm() {
    this.showForm = !this.showForm;
  }

  closeForm() {
    this.showForm = false;
  }




  login() {
    const email = this.contactForm.get('email')?.value;
    const password = this.contactForm.get('password')?.value;

    this.loginService.login(email, password).subscribe({
      next: (res) => {
        if (estEtapeDeuxiemeFacteur(res)) {
          // 202 (lot 1 / 1k) : aucun jeton avant le code reçu par SMS.
          this.etapeCode = res;
          return;
        }
        this.connecte(res);
      },

      error: (err) => {
        // 401 IDENTIFIANTS_INVALIDES, 423 COMPTE_VERROUILLE, 403 COMPTE_DESACTIVE ou TELEPHONE_REQUIS,
        // 503 SMS_INDISPONIBLE : message du serveur.
        const errorMessage = err.error?.message || 'Email ou mot de passe incorrect';
        this.toastr.error(errorMessage, 'Erreur de connexion');
      }
    });
  }

  /** Session ouverte (mot de passe seul, ou après le code) : jeton en mémoire, droits lus. */
  connecte(res: ReponseConnexion) {
    const mustChangePassword = res.mustChangePassword === true;
    this.etapeCode = null;
    this.closeForm();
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
    this.contactForm.get('password')?.reset('');
    if (message) {
      this.toastr.error(message, 'Erreur de connexion');
    }
  }



  SuperAdminLogin() {
    this.router.navigateByUrl('/super-admin-login');
  }

  showToast(message: string) {
    this.toastMessage = message;
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = setTimeout(() => {
      this.toastMessage = null;
    }, 3000);
  }




  ngOnInit(): void {
    setTimeout(() => {
      this.logoMoved = true;
    }, 2000); // 2-second delay before moving the logo
  }

  CodePinPage() {
    this.router.navigateByUrl('/code-pin');
  }
}
