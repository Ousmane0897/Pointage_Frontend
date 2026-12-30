import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';

import { MoiService } from '../../api/services/moi.service';
import { TelephoneSecuriteDto } from '../../api/models/telephone-securite-dto';
import { messageErreurServeur } from '../parametres/message-erreur';

/** Étape de vérification du nouveau numéro (202), quand un fournisseur SMS est branché. */
interface EtapeVerification {
  defi: string;
  telephoneMasque: string;
  expireDansSecondes: number;
}

/**
 * Mon numéro de sécurité (lot 1 / 1k, D9) : le titulaire change le numéro qui reçoit ses codes de
 * connexion, avec son mot de passe ; quand un fournisseur SMS est branché, un code part au
 * nouveau numéro et doit être saisi avant l'enregistrement. Ouvert à tout compte connecté.
 */
@Component({
  selector: 'app-mon-telephone-securite',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="max-w-lg mx-auto p-4 space-y-5" data-testid="ecran-mon-telephone">
      <h1 class="text-2xl font-semibold text-slate-900">Mon numéro de sécurité</h1>

      <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2 text-sm" *ngIf="etat() as e">
        <p>Numéro actuel : <strong data-testid="mon-telephone-actuel">{{ e.telephoneMasque || 'aucun' }}</strong></p>
        <p>Double authentification : {{ e.doubleAuthentificationExigee ? 'exigée pour votre compte' : 'non exigée' }}</p>
        <p *ngIf="!e.verificationParSms" class="text-amber-700">
          Aucun fournisseur SMS n'est branché : le numéro est enregistré sans code de vérification.
        </p>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <ng-container *ngIf="!etape(); else verification">
          <input type="tel" name="telephone" [(ngModel)]="telephone" placeholder="+221 77 123 45 67"
            data-testid="mon-telephone-numero" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
          <input type="password" name="motDePasse" [(ngModel)]="motDePasse" placeholder="Mot de passe"
            autocomplete="current-password" data-testid="mon-telephone-mot-de-passe"
            class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
          <button type="button" (click)="enregistrer()" [disabled]="!telephone.trim() || !motDePasse || envoi()"
            data-testid="mon-telephone-valider"
            class="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Enregistrer</button>
        </ng-container>
        <ng-template #verification>
          <p>Un code a été envoyé au <strong>{{ etape()?.telephoneMasque }}</strong>.</p>
          <input name="code" [(ngModel)]="code" inputmode="numeric" maxlength="6" placeholder="Code reçu par SMS"
            data-testid="mon-telephone-code" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-center tracking-widest">
          <div class="flex gap-2">
            <button type="button" (click)="etape.set(null)" class="flex-1 rounded-xl px-4 py-2 text-sm text-slate-700 hover:bg-slate-100">Annuler</button>
            <button type="button" (click)="verifier()" [disabled]="!codeValide() || envoi()" data-testid="mon-telephone-verifier"
              class="flex-1 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Vérifier</button>
          </div>
        </ng-template>
        <p *ngIf="erreur()" class="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" data-testid="mon-telephone-erreur">{{ erreur() }}</p>
      </section>
    </div>
  `,
})
export class MonTelephoneSecuriteComponent implements OnInit {

  private readonly moi = inject(MoiService);
  private readonly toastr = inject(ToastrService);

  readonly etat = signal<TelephoneSecuriteDto | null>(null);
  readonly etape = signal<EtapeVerification | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly envoi = signal(false);
  telephone = '';
  motDePasse = '';
  code = '';

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.moi.lireMonTelephoneSecurite().subscribe({ next: e => this.etat.set(e), error: () => this.etat.set(null) });
  }

  codeValide(): boolean {
    return /^\d{6}$/.test(this.code.trim());
  }

  enregistrer(): void {
    if (!this.telephone.trim() || !this.motDePasse || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set(null);
    this.moi.changerMonTelephoneSecurite$Response({ body: { telephone: this.telephone.trim(), motDePasse: this.motDePasse } })
      .subscribe({
        next: r => {
          this.envoi.set(false);
          this.motDePasse = '';
          if (r.status === 202) {
            this.code = '';
            this.etape.set(r.body as unknown as EtapeVerification);
            return;
          }
          this.termine(r.body as TelephoneSecuriteDto);
        },
        error: (e: HttpErrorResponse) => this.echec(e),
      });
  }

  verifier(): void {
    const etape = this.etape();
    if (!etape || !this.codeValide() || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set(null);
    this.moi.verifierMonTelephoneSecurite({ body: { defi: etape.defi, code: this.code.trim() } }).subscribe({
      next: dto => {
        this.envoi.set(false);
        this.etape.set(null);
        this.termine(dto);
      },
      error: (e: HttpErrorResponse) => this.echec(e),
    });
  }

  private termine(dto: TelephoneSecuriteDto): void {
    this.etat.set(dto);
    this.telephone = '';
    this.toastr.success('Numéro de sécurité enregistré.', 'Mon compte');
  }

  private echec(e: HttpErrorResponse): void {
    this.envoi.set(false);
    this.erreur.set(messageErreurServeur(e, 'Enregistrement impossible.'));
  }
}
