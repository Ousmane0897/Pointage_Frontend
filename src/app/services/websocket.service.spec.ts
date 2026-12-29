import { TestBed } from '@angular/core/testing';
import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import { WebsocketService } from './websocket.service';
import { LoginService } from './login.service';

/**
 * Abonnements STOMP (lot 1 / 1k : file des notifications persistées, abonnements morts retirés).
 * Client STOMP réel, activation et souscription simulées, comme `websocket.service.jeton.spec.ts`.
 */
describe('WebsocketService', () => {
  let service: WebsocketService;
  let client: Client;
  let subscribe: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(Client.prototype, 'activate').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [WebsocketService, { provide: LoginService, useValue: { getToken: () => 'jeton' } }],
    });
    service = TestBed.inject(WebsocketService);
    client = (service as unknown as { client: Client }).client;
    subscribe = jest.spyOn(client, 'subscribe').mockImplementation(() => ({}) as StompSubscription);
  });

  afterEach(() => jest.restoreAllMocks());

  // ===============================
  // 🟢 INITIALISATION
  // ===============================

  it('crée le service et active STOMP', () => {
    expect(service).toBeTruthy();
    expect(client.activate).toHaveBeenCalled();
  });

  // ===============================
  // 🟢 SUBSCRIPTIONS STOMP
  // ===============================

  /** Rappels enregistrés à la connexion, par destination. */
  const connecter = (): Map<string, (message: IMessage) => void> => {
    const rappels = new Map<string, (message: IMessage) => void>();
    subscribe.mockImplementation((destination: string, cb: (message: IMessage) => void) => {
      rappels.set(destination, cb);
      return {} as StompSubscription;
    });
    client.onConnect({} as never);
    return rappels;
  };

  it('souscrit à la file des notifications et aux diffusions encore publiées (lot 1 / 1k)', () => {
    const rappels = connecter();

    expect([...rappels.keys()].sort()).toEqual([
      '/topic/alertes-terrain',
      '/topic/conges-validations',
      '/topic/stock-validations',
      '/user/queue/notifications',
      '/user/queue/notifications-conges',
    ].sort());
  });

  it("ne souscrit plus aux files mortes ni jamais lues", () => {
    const rappels = connecter();

    for (const morte of [
      '/topic/annulationRequests',
      '/topic/annulationDecisions',
      '/user/queue/annulationResponses',
      '/topic/pointages-terrain',
      '/user/queue/notifications-terrain',
      '/user/queue/notifications-stock',
    ]) {
      expect(rappels.has(morte)).toBe(false);
    }
  });

  // ===============================
  // 🟢 ÉMISSION DES DONNÉES
  // ===============================

  it('émet une notification persistée reçue sur /user/queue/notifications', (done) => {
    const rappels = connecter();

    service.onNotifications().subscribe((data) => {
      expect(data).toEqual({ id: 'n1', type: 'BON_SOUMIS', titre: 'Bon soumis', lue: false });
      done();
    });

    rappels.get('/user/queue/notifications')!(
      { body: JSON.stringify({ id: 'n1', type: 'BON_SOUMIS', titre: 'Bon soumis', lue: false }) } as IMessage);
  });

  it('ignore une notification illisible sans planter', () => {
    const rappels = connecter();
    const recu = jest.fn();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    service.onNotifications().subscribe(recu);

    rappels.get('/user/queue/notifications')!({ body: '{pas du json' } as IMessage);

    expect(recu).not.toHaveBeenCalled();
  });

  // ===============================
  // 🔴 ERREUR STOMP
  // ===============================

  it('doit gérer une erreur STOMP sans planter', () => {
    jest.spyOn(console, 'error').mockImplementation();

    client.onStompError({
      headers: { message: 'Broker error' },
      body: 'Erreur critique'
    } as never);

    expect(console.error).toHaveBeenCalled();
  });
});
