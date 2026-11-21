import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private baseUrl = environment.apiUrl

  constructor(private http: HttpClient) {}

  forgotPassword(email: string) {
    return this.http.post<{ message: string }>(`${this.baseUrl}/auth/forgot-password`, { email: email }); // message est une confirmation de l'envoi du code en provenance du backend
  }

  /** Le code n'est valable que pour l'e-mail qui l'a demandé (5 essais au maximum). */
  resetPassword(email: string, code: string, newPassword: string) {
    return this.http.post<{ message: string }>(`${this.baseUrl}/auth/reset-password`, { email, code, newPassword });
  }
}
