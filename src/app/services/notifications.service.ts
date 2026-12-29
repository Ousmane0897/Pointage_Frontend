import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { MoiService } from '../api/services/moi.service';
import { NotificationDto } from '../api/models/notification-dto';
import { WebsocketService } from './websocket.service';

/** Taille de la page affichée dans le panneau de la cloche. */
export const TAILLE_PANNEAU = 20;

/**
 * Notifications persistées du compte connecté (lot 1 / 1k, D14), lues dans `/api/moi/notifications`
 * (client généré) et reçues en direct sur `/user/queue/notifications`. Le serveur ne sert que les
 * notifications du compte connecté : rien n'est filtré ici.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {

  private readonly moi = inject(MoiService);
  private readonly ws = inject(WebsocketService);

  /** Nombre de notifications non lues (pastille de la cloche). */
  readonly nonLues = signal(0);
  /** Dernières notifications, la plus récente d'abord. */
  readonly liste = signal<NotificationDto[]>([]);

  /** Flux direct : chaque notification reçue s'ajoute en tête et compte comme non lue. */
  enDirect(): Observable<NotificationDto> {
    return this.ws.onNotifications().pipe(
      tap(n => {
        if (this.liste().some(x => x.id === n.id)) {
          return;
        }
        this.liste.update(l => [n, ...l].slice(0, TAILLE_PANNEAU));
        if (!n.lue) {
          this.nonLues.update(c => c + 1);
        }
      }),
    );
  }

  compter(): Observable<number> {
    return this.moi.compterMesNotificationsNonLues().pipe(
      map(r => r['nombre'] ?? 0),
      tap(n => this.nonLues.set(n)),
    );
  }

  charger(nonLuesSeulement = false): Observable<NotificationDto[]> {
    return this.moi.listerMesNotifications({ nonLues: nonLuesSeulement, page: 0, size: TAILLE_PANNEAU }).pipe(
      map(p => p.content ?? []),
      tap(l => this.liste.set(l)),
    );
  }

  marquerLue(id: string): Observable<NotificationDto> {
    return this.moi.marquerNotificationLue({ id }).pipe(
      tap(n => {
        const avant = this.liste().find(x => x.id === id);
        this.liste.update(l => l.map(x => (x.id === id ? n : x)));
        if (avant && !avant.lue) {
          this.nonLues.update(c => Math.max(c - 1, 0));
        }
      }),
    );
  }

  toutLu(): Observable<number> {
    return this.moi.marquerToutesNotificationsLues().pipe(
      map(r => r['marquees'] ?? 0),
      tap(() => {
        this.liste.update(l => l.map(x => ({ ...x, lue: true })));
        this.nonLues.set(0);
      }),
    );
  }
}
