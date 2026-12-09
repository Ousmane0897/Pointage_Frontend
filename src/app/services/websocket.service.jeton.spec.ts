import { TestBed } from '@angular/core/testing';
import { Client } from '@stomp/stompjs';
import { WebsocketService } from './websocket.service';
import { LoginService } from './login.service';

/**
 * Lot 0 sécurité (C6) : le jeton est relu à chaque (re)connexion STOMP.
 * Lot 1 / 1g : ce jeton est celui gardé **en mémoire** par `LoginService` (plus de localStorage).
 */
describe('WebsocketService — jeton au CONNECT', () => {
  let client: Client;
  let getToken: jest.Mock<string | null, []>;

  beforeEach(() => {
    jest.spyOn(Client.prototype, 'activate').mockImplementation(() => undefined);
    jest.spyOn(Client.prototype, 'deactivate').mockImplementation(() => Promise.resolve());
    getToken = jest.fn<string | null, []>().mockReturnValue(null);
    TestBed.configureTestingModule({
      providers: [WebsocketService, { provide: LoginService, useValue: { getToken } }],
    });
    client = (TestBed.inject(WebsocketService) as unknown as { client: Client }).client;
  });

  afterEach(() => jest.restoreAllMocks());

  it('envoie le jeton courant, pas celui du démarrage du service', async () => {
    getToken.mockReturnValue('jeton-apres-connexion');
    await client.beforeConnect(client);
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer jeton-apres-connexion' });
  });

  it('suit le jeton rafraîchi à la reconnexion suivante', async () => {
    getToken.mockReturnValue('jeton-1');
    await client.beforeConnect(client);
    getToken.mockReturnValue('jeton-2');
    await client.beforeConnect(client);
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer jeton-2' });
  });

  it('ne lit plus le localStorage', async () => {
    localStorage.setItem('token', 'ancien-jeton');
    try {
      await client.beforeConnect(client);
      expect(client.deactivate).toHaveBeenCalled();
    } finally {
      localStorage.removeItem('token');
    }
  });

  it('ne tente pas de connexion sans jeton', async () => {
    getToken.mockReturnValue(null);
    await client.beforeConnect(client);
    expect(client.deactivate).toHaveBeenCalled();
  });
});
