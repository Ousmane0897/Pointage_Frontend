import { Injectable, inject } from '@angular/core';
import SockJS from 'sockjs-client';
import { Client, IMessage } from '@stomp/stompjs';
import { Subject, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoginService } from './login.service';
import { AlerteTerrain } from '../models/terrain-alerte.model';
import { PointageTerrain } from '../models/terrain-pointage.model';
import {
  TOPIC_ALERTES_TERRAIN,
  TOPIC_POINTAGES_TERRAIN,
  QUEUE_NOTIFICATIONS_TERRAIN,
} from '../constants/terrain.constants';
import {
  TOPIC_STOCK_VALIDATIONS,
  QUEUE_NOTIFICATIONS_STOCK,
} from '../constants/stock.constants';
import { NotificationValidationStock } from '../models/stock-v2-workflow.model';
import {
  TOPIC_CONGES_VALIDATIONS,
  QUEUE_NOTIFICATIONS_CONGES,
} from '../constants/conges.constants';
import { NotificationValidationConge } from '../models/conge.model';

/**
 * Charge utile pour les notifications ciblées du module Exploitation Terrain
 * (envoyées via `/user/queue/notifications-terrain` à un superviseur précis).
 */
export interface NotificationTerrain {
  type: 'ALERTE_OUVERTE' | 'ALERTE_ESCALADEE' | 'ALERTE_TRAITEE' | 'INFO';
  titre: string;
  message: string;
  alerteId?: string;
  niveau?: string;
  dateEmission: string;
}

/**
 * Demande d'annulation de planification (`/topic/annulationRequests`, ancien module).
 * Format non contractualisé : champs connus facultatifs, le reste conservé tel quel.
 */
export interface MessageDemandeAnnulation {
  id?: string;
  planificationId?: string;
  prenomNom?: string;
  motif?: string;
  requestedBy?: string;
  dateRequest?: string;
  [champ: string]: unknown;
}

/** Décision ou réponse d'annulation (`/topic/annulationDecisions`, `/user/queue/annulationResponses`). */
export type MessageAnnulation = Record<string, unknown>;

@Injectable({ providedIn: 'root' })
export class WebsocketService {
  private client: Client;
  private annulationRequests$ = new Subject<MessageDemandeAnnulation>();
  private annulationDecisions$ = new Subject<MessageAnnulation>();
  private annulationResponses$ = new Subject<MessageAnnulation>();

  // ─── Module Exploitation Terrain (5.2) ─────────────────────────────────
  private alertesTerrain$ = new Subject<AlerteTerrain>();
  private pointagesTerrain$ = new Subject<PointageTerrain>();
  private notificationsTerrain$ = new Subject<NotificationTerrain>();

  // ─── Module Stock v2 (7.4 Contrôle des mouvements) ─────────────────────
  private stockValidations$ = new Subject<NotificationValidationStock>();
  private notificationsStock$ = new Subject<NotificationValidationStock>();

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

      // Souscriptions aux topics
      this.client.subscribe('/topic/annulationRequests', (msg: IMessage) => {
        this.annulationRequests$.next(JSON.parse(msg.body) as MessageDemandeAnnulation);
      });

      this.client.subscribe('/topic/annulationDecisions', (msg: IMessage) => {
        this.annulationDecisions$.next(JSON.parse(msg.body) as MessageAnnulation);
      });

      this.client.subscribe('/user/queue/annulationResponses', (msg: IMessage) => {
        this.annulationResponses$.next(JSON.parse(msg.body) as MessageAnnulation);
      });

      // ─── Module Exploitation Terrain (5.2) ─────────────────────────────
      this.client.subscribe(TOPIC_ALERTES_TERRAIN, (msg: IMessage) => {
        try {
          this.alertesTerrain$.next(JSON.parse(msg.body) as AlerteTerrain);
        } catch (e) {
          console.error('Payload alerte terrain invalide', e);
        }
      });

      this.client.subscribe(TOPIC_POINTAGES_TERRAIN, (msg: IMessage) => {
        try {
          this.pointagesTerrain$.next(JSON.parse(msg.body) as PointageTerrain);
        } catch (e) {
          console.error('Payload pointage terrain invalide', e);
        }
      });

      this.client.subscribe(QUEUE_NOTIFICATIONS_TERRAIN, (msg: IMessage) => {
        try {
          this.notificationsTerrain$.next(JSON.parse(msg.body) as NotificationTerrain);
        } catch (e) {
          console.error('Payload notification terrain invalide', e);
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

      this.client.subscribe(QUEUE_NOTIFICATIONS_STOCK, (msg: IMessage) => {
        try {
          this.notificationsStock$.next(JSON.parse(msg.body) as NotificationValidationStock);
        } catch (e) {
          console.error('Payload notification stock invalide', e);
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

  // Observables exposés pour les composants
  onAnnulationRequests(): Observable<MessageDemandeAnnulation> {
    return this.annulationRequests$.asObservable();
  }

  onAnnulationDecisions(): Observable<MessageAnnulation> {
    return this.annulationDecisions$.asObservable();
  }

  onAnnulationResponses(): Observable<MessageAnnulation> {
    return this.annulationResponses$.asObservable();
  }

  // ─── Module Exploitation Terrain (5.2) ───────────────────────────────────

  /** Flux temps réel des alertes terrain (broadcast superviseurs). */
  onAlertesTerrain(): Observable<AlerteTerrain> {
    return this.alertesTerrain$.asObservable();
  }

  /** Flux temps réel des pointages terrain (optionnel — broadcast). */
  onPointagesTerrain(): Observable<PointageTerrain> {
    return this.pointagesTerrain$.asObservable();
  }

  /** Notifications ciblées (queue utilisateur) — escalade vers le destinataire. */
  onNotificationsTerrain(): Observable<NotificationTerrain> {
    return this.notificationsTerrain$.asObservable();
  }

  // ─── Module Stock v2 (7.4 Contrôle des mouvements) ───────────────────────

  /** Flux temps réel des validations de bons (broadcast — soumission/décision). */
  onStockValidations(): Observable<NotificationValidationStock> {
    return this.stockValidations$.asObservable();
  }

  /** Notifications ciblées (queue utilisateur) — validateur / superviseur stock. */
  onNotificationsStock(): Observable<NotificationValidationStock> {
    return this.notificationsStock$.asObservable();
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
