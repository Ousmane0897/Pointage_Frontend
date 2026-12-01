import { TestBed } from '@angular/core/testing';
import { WebsocketService } from './websocket.service';
import { Client, IMessage } from '@stomp/stompjs';

// ===============================
// 🔴 MOCK SockJS (global)
// ===============================
(window as unknown as { SockJS: () => object }).SockJS = function () {
  return {};
};

// ===============================
// 🔴 MOCK STOMP CLIENT
// ===============================
class MockStompClient {
  onConnect!: (frame: unknown) => void;
  onStompError!: (frame: unknown) => void;

  activate = jest.fn();
  subscribe = jest.fn();
}

describe('WebsocketService (Jasmine)', () => {
  let service: WebsocketService;
  let stompClientInstance: MockStompClient;

  beforeEach(() => {
    // 🧠 Intercepter la création du Client STOMP
    jest.spyOn(Client.prototype, 'activate').mockImplementation(() => {
      // rien à faire ici, activation simulée
    });

    // ⚠️ On remplace directement le Client dans le service
    jest.spyOn(Client.prototype as unknown as { constructor: () => MockStompClient }, 'constructor').mockImplementation(() => {
      stompClientInstance = new MockStompClient();
      return stompClientInstance;
    });

    TestBed.configureTestingModule({
      providers: [WebsocketService]
    });

    service = TestBed.inject(WebsocketService);

    // ⚠️ Récupération directe du client créé dans le service
    stompClientInstance = (service as unknown as { client: MockStompClient }).client;
  });

  // ===============================
  // 🟢 INITIALISATION
  // ===============================

  it('doit créer le service et activer STOMP', () => {
    expect(service).toBeTruthy();
    expect(stompClientInstance.activate).toHaveBeenCalled();
  });

  // ===============================
  // 🟢 SUBSCRIPTIONS STOMP
  // ===============================

  it('doit souscrire aux topics à la connexion', () => {
    stompClientInstance.onConnect({});

    expect(stompClientInstance.subscribe).toHaveBeenCalledWith(
      '/topic/annulationRequests',
      expect.any(Function)
    );

    expect(stompClientInstance.subscribe).toHaveBeenCalledWith(
      '/topic/annulationDecisions',
      expect.any(Function)
    );

    expect(stompClientInstance.subscribe).toHaveBeenCalledWith(
      '/user/queue/annulationResponses',
      expect.any(Function)
    );
  });

  // ===============================
  // 🟢 ÉMISSION DES DONNÉES
  // ===============================

  it('doit émettre une annulation request', (done) => {
    let callback!: (message: IMessage) => void;

    stompClientInstance.subscribe.mockImplementation((_, cb) => {
      callback = cb;
    });

    stompClientInstance.onConnect({});

    service.onAnnulationRequests().subscribe((data) => {
      expect(data).toEqual({ id: 1 });
      done();
    });

    callback({ body: JSON.stringify({ id: 1 }) } as IMessage);
  });

  it('doit émettre une annulation decision', (done) => {
    let callback!: (message: IMessage) => void;

    stompClientInstance.subscribe.mockImplementation((_, cb) => {
      callback = cb;
    });

    stompClientInstance.onConnect({});

    service.onAnnulationDecisions().subscribe((data) => {
      expect(data).toEqual({ decision: 'OK' });
      done();
    });

    callback({ body: JSON.stringify({ decision: 'OK' }) } as IMessage);
  });

  it('doit émettre une annulation response', (done) => {
    let callback!: (message: IMessage) => void;

    stompClientInstance.subscribe.mockImplementation((_, cb) => {
      callback = cb;
    });

    stompClientInstance.onConnect({});

    service.onAnnulationResponses().subscribe((data) => {
      expect(data).toEqual({ status: 'DONE' });
      done();
    });

    callback({ body: JSON.stringify({ status: 'DONE' }) } as IMessage);
  });

  // ===============================
  // 🔴 ERREUR STOMP
  // ===============================

  it('doit gérer une erreur STOMP sans planter', () => {
    jest.spyOn(console, 'error').mockImplementation();

    stompClientInstance.onStompError({
      headers: { message: 'Broker error' },
      body: 'Erreur critique'
    });

    expect(console.error).toHaveBeenCalled();
  });
});
