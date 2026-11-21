import { TestBed } from '@angular/core/testing';
import { Client } from '@stomp/stompjs';
import { WebsocketService } from './websocket.service';

/** Lot 0 sécurité (C6) : le jeton est relu à chaque (re)connexion STOMP. */
describe('WebsocketService — jeton au CONNECT', () => {
  let client: Client;

  beforeEach(() => {
    spyOn(Client.prototype, 'activate').and.callFake(() => { });
    spyOn(Client.prototype, 'deactivate').and.callFake(() => Promise.resolve());
    TestBed.configureTestingModule({ providers: [WebsocketService] });
    client = (TestBed.inject(WebsocketService) as any).client;
  });

  afterEach(() => localStorage.removeItem('token'));

  it('envoie le jeton courant, pas celui du démarrage du service', async () => {
    localStorage.setItem('token', 'jeton-apres-connexion');
    await client.beforeConnect(client);
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer jeton-apres-connexion' });
  });

  it('ne tente pas de connexion sans jeton', async () => {
    localStorage.removeItem('token');
    await client.beforeConnect(client);
    expect(client.deactivate).toHaveBeenCalled();
  });
});
