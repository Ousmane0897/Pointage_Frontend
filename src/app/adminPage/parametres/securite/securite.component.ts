import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

import { environment } from '../../../../environments/environment';
import { ParametresSecuriteService } from '../../../api/services/parametres-securite.service';
import { DeveloppementService } from '../../../api/services/developpement.service';
import { EtatSecuriteDto } from '../../../api/models/etat-securite-dto';
import { SmsDeveloppementDto } from '../../../api/models/sms-developpement-dto';
import { DroitsService } from '../../../services/droits.service';
import { messageErreurServeur } from '../message-erreur';

/** Comptes DIRECTION actifs avec numéro exigés avant de brancher la double authentification (annexe 1k). */
export const DIRECTION_AVEC_NUMERO_MIN = 2;

/**
 * Paramètres et accès › Sécurité et SMS (lot 1 / 1k, D9, D11) : fournisseur SMS, double
 * authentification demandée et effective, comptes sans numéro, comptes DIRECTION avec numéro
 * (conditions de branchement de l'annexe 1k). Hors production, les SMS du fournisseur factice
 * (`/api/developpement/sms`, `parametres.journaux`) : la route n'existe pas en production.
 */
@Component({
  selector: 'app-securite',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './securite.component.html',
})
export class SecuriteComponent implements OnInit {

  private readonly api = inject(ParametresSecuriteService);
  private readonly developpement = inject(DeveloppementService);
  private readonly droits = inject(DroitsService);

  readonly MIN_DIRECTION = DIRECTION_AVEC_NUMERO_MIN;
  readonly etat = signal<EtatSecuriteDto | null>(null);
  readonly erreur = signal<string | null>(null);

  /** SMS de développement : jamais en production, `parametres.journaux` en lecture. */
  readonly smsVisibles = !environment.production && this.droits.peut('parametres.journaux');
  readonly sms = signal<SmsDeveloppementDto[]>([]);
  filtreNumero = '';

  ngOnInit(): void {
    this.charger();
    if (this.smsVisibles) {
      this.chargerSms();
    }
  }

  charger(): void {
    this.erreur.set(null);
    this.api.lireEtatSecurite().subscribe({
      next: e => this.etat.set(e),
      error: (e: HttpErrorResponse) => this.erreur.set(messageErreurServeur(e, 'État de la sécurité indisponible.')),
    });
  }

  chargerSms(): void {
    const numero = this.filtreNumero.trim();
    this.developpement.listerSmsDeveloppement(numero ? { numero } : {}).subscribe({
      next: l => this.sms.set(l),
      error: () => this.sms.set([]),
    });
  }
}
