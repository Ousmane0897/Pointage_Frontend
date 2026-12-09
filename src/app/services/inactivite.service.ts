import { Injectable, NgZone, inject } from '@angular/core';
import { ToastrService } from 'ngx-toastr';

import { DroitsService } from './droits.service';
import { LoginService } from './login.service';

/** Événements qui comptent comme une activité de l'utilisateur. */
const EVENEMENTS = ['mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const;

/**
 * Déconnexion après inactivité (lot 1 / 1g, CDC §14) : sans action de l'utilisateur pendant
 * `inactiviteMinutes` (paramètre serveur `securite.session.inactiviteMinutes`, lu dans
 * `GET /api/moi/droits`), la session est fermée (révocation côté serveur) avec un message.
 *
 * Le serveur mesure aussi l'inactivité (refus du rafraîchissement au-delà du délai plus une
 * marge) : ce service ferme proprement l'écran, le serveur garantit la fin de session.
 *
 * Une vérification par minute compare l'heure de la dernière activité à l'horloge : pas de
 * minuterie longue qui dériverait quand l'onglet est en arrière-plan (et compatible avec
 * `page.clock` dans les essais e2e).
 */
@Injectable({ providedIn: 'root' })
export class InactiviteService {

  private readonly login = inject(LoginService);
  private readonly droits = inject(DroitsService);
  private readonly toastr = inject(ToastrService);
  private readonly zone = inject(NgZone);

  private derniereActivite = Date.now();
  private demarre = false;

  /** Écoute l'activité et vérifie chaque minute (une seule fois par application). */
  demarrer(): void {
    if (this.demarre || typeof window === 'undefined') {
      return;
    }
    this.demarre = true;
    const noter = () => (this.derniereActivite = Date.now());
    this.zone.runOutsideAngular(() => {
      EVENEMENTS.forEach(e => window.addEventListener(e, noter, { passive: true }));
      window.setInterval(() => this.verifier(), 60_000);
    });
  }

  /** Vérification (publique pour les tests) : ferme la session si le délai est dépassé. */
  verifier(maintenant = Date.now()): void {
    if (!this.login.isLoggedIn()) {
      this.derniereActivite = maintenant;
      return;
    }
    const delaiMs = this.droits.inactiviteMinutes() * 60_000;
    if (maintenant - this.derniereActivite >= delaiMs) {
      this.zone.run(() => {
        this.toastr.info('Session fermée après une période d\'inactivité.', 'Déconnexion');
        this.login.deconnecter();
      });
    }
  }

  /** Activité enregistrée (tests). */
  noterActivite(maintenant = Date.now()): void {
    this.derniereActivite = maintenant;
  }
}
