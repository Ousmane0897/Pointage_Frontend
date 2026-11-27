import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LoginService } from '../services/login.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-super-admin-login-page',
  imports: [
    FormsModule,
    CommonModule
  ],
  templateUrl: './super-admin-login-page.component.html',
  styleUrl: './super-admin-login-page.component.scss'
})
export class SuperAdminLoginPageComponent {

  email = '';
  password = '';
  showPassword = false;

  constructor(private router: Router,
    private loginService: LoginService,
    private toastr: ToastrService) { }


  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }


  login() {

    this.loginService.login(this.email, this.password).subscribe({
      next: (res) => {

        this.loginService.setToken(res.token);
        const decoded = this.loginService.decodeToken();
        const mustChangePassword = decoded?.mustChangePassword === true;

        // Droits par module copiés depuis le jeton, comme à la connexion par l'accueil :
        // sans cela, la sidebar et moduleGuard lisaient des droits vides (ou ceux du compte
        // précédent) pour tout compte qui n'est pas SUPERADMIN.
        this.loginService.notifyPermissionsChanged();

        if (mustChangePassword) {
          this.toastr.info('Veuillez changer votre mot de passe lors de votre première connexion.', 'Information');
        } else {
          this.toastr.success('Connexion réussie !', 'Bienvenue');
        }

        setTimeout(() => {
          this.router.navigateByUrl(mustChangePassword ? '/change-password' : '/admin/exploitation-v2/dashboard');
        }, 200);
      },

      error: (err) => {
        const errorMessage = err.error?.message || 'Email ou mot de passe incorrect';
        this.toastr.error(errorMessage, 'Erreur de connexion');
      }
    });
  }

}
