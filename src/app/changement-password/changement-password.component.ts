import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LoginService } from '../services/login.service';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';

@Component({
  selector: 'app-changement-password',
  imports: [CommonModule,
    FormsModule,
    MatInputModule,
    MatFormFieldModule],
  templateUrl: './changement-password.component.html',
  styleUrl: './changement-password.component.scss'
})
export class ChangementPasswordComponent {

  constructor(private loginService: LoginService, private toastr: ToastrService, private router: Router) { }

  model = {
    oldPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  };

  submit(form: NgForm) {

    // Validate form inputs
    if (form.invalid) {
      this.toastr.error('Veuillez remplir tous les champs correctement', 'Erreur');
      return;
    }

    // Le compte est celui du jeton (serveur) ; le nouveau jeton d'accès reste en mémoire.
    this.loginService.changePassword(this.model.oldPassword, this.model.newPassword, this.model.confirmNewPassword)
      .subscribe({
        next: res => {
          this.toastr.success(res.message || 'Mot de passe changé', 'Succès');
          this.router.navigateByUrl('/admin/exploitation-v2/dashboard');
        },
        error: err => {
          this.toastr.error(err.error?.message || 'Erreur lors du changement', 'Erreur');
        }
      });
  }


}