import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

import { EtapeDeuxiemeFacteur, LoginService, ReponseConnexion } from '../../services/login.service';

/**
 * Délai avant de pouvoir redemander un code. C'est le réglage de départ du serveur
 * (`securite.deuxiemeFacteur.delaiRenvoiSecondes`) ; le serveur reste seul juge (429 s'il est trop tôt).
 */

/** Codes d'erreur après lesquels l'étape est terminée : il faut se reconnecter. */
const FIN_ETAPE = new Set(['CODE_EXPIRE', 'DEFI_INVALIDE', 'COMPTE_VERROUILLE', 'COMPTE_DESACTIVE']);

/** Message affiché pour une erreur de l'étape du code ; celui du serveur sinon. */
export function messageErreurCode(err: HttpErrorResponse): string {
  const code = (err.error as { error?: string } | null)?.error;
  const message = (err.error as { message?: string } | null)?.message;
  switch (code) {
    case 'CODE_INVALIDE': return 'Code incorrect. Vérifiez le SMS reçu.';
    case 'CODE_EXPIRE': return message || 'Ce code a expiré. Reconnectez-vous.';
    case 'DEFI_INVALIDE': return 'Étape terminée. Reconnectez-vous.';
    case 'COMPTE_VERROUILLE': return message || 'Trop de codes faux : le compte est verrouillé quelques minutes.';
    case 'ENVOIS_LIMITES': return message || "Trop d'envois de code. Réessayez plus tard.";
    case 'TROP_DE_REQUETES': return 'Trop de requêtes. Réessayez dans une minute.';
    case 'SMS_INDISPONIBLE': return "L'envoi du SMS a échoué. Demandez un nouveau code.";
    default: return message || 'Vérification impossible. Réessayez.';
  }
}

/**
 * Étape du second facteur (lot 1 / 1k, D9) : saisie du code reçu par SMS, renvoi avec compte à
 * rebours. Partagée par l'écran d'accueil et l'écran de la Directrice. Émet `connecte` quand la
 * session est ouverte, `abandon` quand l'étape est terminée (code expiré, verrouillage) ou annulée.
 */
@Component({
  selector: 'app-etape-code',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form (ngSubmit)="valider()" class="space-y-4" data-testid="connexion-etape-code">
      <p class="text-sm text-gray-700">
        Un code à 6 chiffres a été envoyé par SMS au <strong>{{ telephone() }}</strong>.
      </p>
      <input
        data-testid="connexion-code"
        name="code"
        [(ngModel)]="code"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="6"
        placeholder="Code reçu par SMS"
        aria-label="Code reçu par SMS"
        class="w-full p-3 border border-gray-300 rounded tracking-widest text-center text-xl
               focus:outline-none focus:ring-2 focus:ring-amber-500" />
      <p *ngIf="erreur()" class="text-red-600 text-sm" role="alert" data-testid="connexion-code-erreur">{{ erreur() }}</p>
      <button
        type="submit"
        data-testid="connexion-code-valider"
        [disabled]="!codeValide() || enCours()"
        class="w-full bg-amber-600 text-white text-xl py-3 rounded hover:bg-amber-800 transition disabled:opacity-50">
        Valider le code
      </button>
      <div class="flex justify-between items-center text-sm">
        <button
          type="button"
          data-testid="connexion-code-renvoyer"
          (click)="renvoyer()"
          [disabled]="attente() > 0 || enCours()"
          class="text-blue-700 hover:underline disabled:text-gray-400 disabled:no-underline">
          {{ attente() > 0 ? 'Nouveau code dans ' + attente() + ' s' : 'Renvoyer un code' }}
        </button>
        <button type="button" (click)="abandon.emit()" class="text-gray-600 hover:underline">
          Revenir
        </button>
      </div>
    </form>
  `,
})
export class EtapeCodeComponent implements OnInit {

  private readonly loginService = inject(LoginService);
  private readonly destroyRef = inject(DestroyRef);

  @Input({ required: true }) etape!: EtapeDeuxiemeFacteur;
  @Output() readonly connecte = new EventEmitter<ReponseConnexion>();
  @Output() readonly abandon = new EventEmitter<string | null>();

  code = '';
  readonly telephone = signal('');
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly attente = signal(0);
  private minuterie: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.telephone.set(this.etape.telephoneMasque);
    this.demarrerAttente();
    this.destroyRef.onDestroy(() => this.arreterAttente());
  }

  codeValide(): boolean {
    return /^\d{6}$/.test(this.code.trim());
  }

  valider(): void {
    if (!this.codeValide() || this.enCours()) {
      return;
    }
    this.enCours.set(true);
    this.erreur.set(null);
    this.loginService.verifierCode(this.etape.defi, this.code.trim()).subscribe({
      next: r => {
        this.enCours.set(false);
        this.connecte.emit(r);
      },
      error: (err: HttpErrorResponse) => this.echec(err),
    });
  }

  renvoyer(): void {
    if (this.attente() > 0 || this.enCours()) {
      return;
    }
    this.enCours.set(true);
    this.erreur.set(null);
    this.loginService.renvoyerCode(this.etape.defi).subscribe({
      next: e => {
        this.enCours.set(false);
        this.etape = e;
        this.telephone.set(e.telephoneMasque);
        this.code = '';
        this.demarrerAttente();
      },
      error: (err: HttpErrorResponse) => this.echec(err),
    });
  }

  private echec(err: HttpErrorResponse): void {
    this.enCours.set(false);
    const message = messageErreurCode(err);
    const code = (err.error as { error?: string } | null)?.error ?? '';
    if (FIN_ETAPE.has(code)) {
      this.abandon.emit(message);
      return;
    }
    this.erreur.set(message);
  }

  private demarrerAttente(): void {
    this.arreterAttente();
    // Délai annoncé par le serveur (paramètre daté ; il reste juge du renvoi : 429).
    const delai = this.etape.delaiRenvoiSecondes;
    this.attente.set(Math.max(delai, 0));
    if (delai <= 0) {
      return;
    }
    this.minuterie = setInterval(() => {
      const reste = this.attente() - 1;
      this.attente.set(Math.max(reste, 0));
      if (reste <= 0) {
        this.arreterAttente();
      }
    }, 1000);
  }

  private arreterAttente(): void {
    if (this.minuterie) {
      clearInterval(this.minuterie);
      this.minuterie = null;
    }
  }
}
