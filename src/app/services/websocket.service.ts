import { Injectable, inject } from '@angular/core';
import SockJS from 'sockjs-client';
import { Client, IMessage } from '@stomp/stompjs';
import { Subject, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoginService } from './login.service';
import { AlerteTerrain } from '../models/terrain-alerte.model';
import { TOPIC_ALERTES_TERRAIN } from '../constants/terrain.constants';
import { TOPIC_STOCK_VALIDATIONS } from '../constants/stock.constants';
import { NotificationDto } from '../api/models/notification-dto';
import { NotificationValidationStock } from '../models/stock-v2-workflow.model';
import {
  TOPIC_CONGES_VALIDATIONS,
  QUEUE_NOTIFICATIONS_CONGES,
} from '../constants/conges.constants';
import { NotificationValidationConge } from '../models/conge.model';

/**
 * File personnelle des notifications persistées (lot 1 / 1k, D14) : le serveur y pousse chaque
 * notification au compte destinataire (principal STOMP = identifiant du compte). Remplace les
 * anciennes files `/user/queue/notifications-terrain` et `/user/queue/notifications-stock`.
 */
export const QUEUE_NOTIFICATIONS = '/user/queue/notifications';

@Injectable({ providedIn: 'root' })
export class WebsocketService {
  private client: Client;

  // ─── Notifications persistées (lot 1 / 1k) ─────────────────────────────
  private notifications$ = new Subject<NotificationDto>();

  // ─── Module Exploitation Terrain (5.2) ─────────────────────────────────
  private alertesTerrain$ = new Subject<AlerteTerrain>();

  // ─── Module Stock v2 (7.4 Contrôle des mouvements) ─────────────────────
  private stockValidations$ = new Subject<NotificationValidationStock>();

  // ─── Module RH (6.2 — validation des congés) ───────────────────────────
  private congesValidations$ = new Subject<NotificationValidationConge>();
  private notificationsConges$ = new Subject<NotificationValidationConge>();

  /** Jeton d'accès en mémoire (lot 1 / 1g), relu à chaque (re)connexion. */
  private readonly loginService = inject(LoginService);

  constructor() {
    // SockJS exige une URL absolue. En dev/local on configure wsUrl en relatif ('/ws',
    // proxifié par nginx) : on reconstruit alors l'origine courante. En prod distant,
    // wsUrl est déjà une URL absolue (https://...) → utilisée telle quelle.
    const wsUrl = environment.wsUrl.startsWith('http')
      ? environment.wsUrl
      : `${window.location.origin}${environment.wsUrl}`;

    this.client = new Client({
      webSocketFactory: () => new SockJS(wsUrl), // ton API en prod ou localhost
      reconnectDelay: 5000,
      debug: (str: string) => console.log('STOMP: ', str),
      // Le serveur valide le JWT au CONNECT (lot 0 sécurité) : le jeton est relu à chaque
      // (re)connexion — jamais figé au démarrage du service, qui précède souvent la connexion
      // de l'utilisateur. Sans jeton, on n'envoie rien : la tentative serait refusée.
      beforeConnect: () => {
        const token = this.loginService.getToken();
        if (!token) {
          this.client.deactivate();
          return;
        }
        this.client.connectHeaders = { Authorization: `Bearer ${token}` };
      }
    });

    this.client.onConnect = (frame) => {
      console.log('STOMP connecté', frame);

      // ─── Notifications persistées (lot 1 / 1k) ───────────────────────
      this.client.subscribe(QUEUE_NOTIFICATIONS, (msg: IMessage) => {
        try {
          this.notifications$.next(JSON.parse(msg.body) as NotificationDto);
        } catch (e) {
          console.error('Payload notification invalide', e);
        }
      });

      // ─── Module Exploitation Terrain (5.2) ─────────────────────────────
      this.client.subscribe(TOPIC_ALERTES_TERRAIN, (msg: IMessage) => {
        try {
          this.alertesTerrain$.next(JSON.parse(msg.body) as AlerteTerrain);
        } catch (e) {
          console.error('Payload alerte terrain invalide', e);
        }
      });

      // ─── Module Stock v2 (7.4 Contrôle des mouvements) ─────────────────
      this.client.subscribe(TOPIC_STOCK_VALIDATIONS, (msg: IMessage) => {
        try {
          this.stockValidations$.next(JSON.parse(msg.body) as NotificationValidationStock);
        } catch (e) {
          console.error('Payload validation stock invalide', e);
        }
      });

      // ─── Module RH (6.2 — validation des congés) ───────────────────────
      this.client.subscribe(TOPIC_CONGES_VALIDATIONS, (msg: IMessage) => {
        try {
          this.congesValidations$.next(JSON.parse(msg.body) as NotificationValidationConge);
        } catch (e) {
          console.error('Payload validation congé invalide', e);
        }
      });

      this.client.subscribe(QUEUE_NOTIFICATIONS_CONGES, (msg: IMessage) => {
        try {
          this.notificationsConges$.next(JSON.parse(msg.body) as NotificationValidationConge);
        } catch (e) {
          console.error('Payload notification congé invalide', e);
        }
      });
    };

    this.client.onStompError = (frame) => {
      console.error('Erreur du broker STOMP:', frame.headers['message']);
      console.error('Détails supplémentaires:', frame.body);
    };

    // Activation du client
    this.client.activate();
  }

  /** Notifications persistées du compte connecté (cloche de l'en-tête, lot 1 / 1k). */
  onNotifications(): Observable<NotificationDto> {
    return this.notifications$.asObservable();
  }

  // ─── Module Exploitation Terrain (5.2) ───────────────────────────────────

  /** Flux temps réel des alertes terrain (broadcast superviseurs). */
  onAlertesTerrain(): Observable<AlerteTerrain> {
    return this.alertesTerrain$.asObservable();
  }

  // ─── Module Stock v2 (7.4 Contrôle des mouvements) ───────────────────────

  /** Flux temps réel des validations de bons (broadcast — soumission/décision). */
  onStockValidations(): Observable<NotificationValidationStock> {
    return this.stockValidations$.asObservable();
  }

  // ─── Module RH (6.2 — validation des congés) ─────────────────────────────

  /** Flux temps réel des transitions du circuit de congés (broadcast). */
  onCongesValidations(): Observable<NotificationValidationConge> {
    return this.congesValidations$.asObservable();
  }

  /** Notifications ciblées — validateur du niveau attendu, puis demandeur. */
  onNotificationsConges(): Observable<NotificationValidationConge> {
    return this.notificationsConges$.asObservable();
  }
}
