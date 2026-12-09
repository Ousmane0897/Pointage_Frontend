import { creerEspion } from '../../../testing/espions';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { NotificationComponent } from './notification.component';
import { MessageAnnulation, MessageDemandeAnnulation, WebsocketService } from '../../services/websocket.service';

describe('NotificationComponent', () => {
  let component: NotificationComponent;
  let fixture: ComponentFixture<NotificationComponent>;
  let wsService: jest.Mocked<WebsocketService>;

  // 🔹 Subjects pour simuler les flux WebSocket
  const annulationRequests$ = new Subject<MessageDemandeAnnulation>();
  const annulationDecisions$ = new Subject<MessageAnnulation>();
  const annulationResponses$ = new Subject<MessageAnnulation>();

  beforeEach(async () => {
    wsService = creerEspion('WebsocketService', [
      'onAnnulationRequests',
      'onAnnulationDecisions',
      'onAnnulationResponses'
    ]);

    wsService.onAnnulationRequests.mockReturnValue(annulationRequests$);
    wsService.onAnnulationDecisions.mockReturnValue(annulationDecisions$);
    wsService.onAnnulationResponses.mockReturnValue(annulationResponses$);

    await TestBed.configureTestingModule({
      imports: [NotificationComponent],
      providers: [{ provide: WebsocketService, useValue: wsService }]
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationComponent);
    component = fixture.componentInstance;

    // 🔇 Mock de l’audio (évite erreur navigateur)
    jest.spyOn(component as unknown as { playNotificationSound: () => void }, 'playNotificationSound').mockImplementation();

    fixture.detectChanges(); // déclenche ngOnInit
  });

  // =====================================================
  // 1️⃣ Création
  // =====================================================
  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // =====================================================
  // 2️⃣ Réception d’une nouvelle demande
  // =====================================================
  it('should add a new pending request and update count', () => {
    const request = { id: 'REQ1', motif: 'Urgent' };

    annulationRequests$.next(request);

    expect(component.pendingRequests.length).toBe(1);
    expect(component.pendingCount).toBe(1);
    expect((component as unknown as { playNotificationSound: () => void }).playNotificationSound).toHaveBeenCalled();
  });

  // =====================================================
  // 3️⃣ Éviter les doublons
  // =====================================================
  it('should not add duplicate requests', () => {
    const request = { id: 'REQ1' };

    annulationRequests$.next(request);
    annulationRequests$.next(request); // même id

    expect(component.pendingRequests.length).toBe(1);
    expect(component.pendingCount).toBe(1);
  });

  // =====================================================
  // 4️⃣ validate() → suppression
  // =====================================================
  it('should remove request after validation', () => {
    component.pendingRequests = [
      { id: 'REQ1' },
      { id: 'REQ2' }
    ];
    component.pendingCount = 2;

    component.validate(true, 'REQ1');

    expect(component.pendingRequests.length).toBe(1);
    expect(component.pendingRequests[0].id).toBe('REQ2');
    expect(component.pendingCount).toBe(1);
  });

  // =====================================================
  // 5️⃣ Modale
  // =====================================================
  it('should open and close validation modal', () => {
    component.openModal();
    expect(component.showValidationModal).toBe(true);

    component.closeValidationModal();
    expect(component.showValidationModal).toBe(false);
  });

  // =====================================================
  // 6️⃣ ngOnDestroy → unsubscribe
  // =====================================================
  it('should unsubscribe from all subscriptions on destroy', () => {
    const spy = jest.spyOn(component['subs'][0], 'unsubscribe');

    component.ngOnDestroy();

    expect(spy).toHaveBeenCalled();
  });
});
