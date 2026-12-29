import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of } from 'rxjs';

import { ClocheNotificationsComponent } from './cloche-notifications.component';
import { NotificationsService } from '../../services/notifications.service';
import { MoiService } from '../../api/services/moi.service';
import { WebsocketService } from '../../services/websocket.service';
import { NotificationDto } from '../../api/models/notification-dto';

/** Cloche de l'en-tête (lot 1 / 1k) : vrai NotificationsService, client généré et WebSocket simulés. */
describe('ClocheNotificationsComponent', () => {
  let fixture: ComponentFixture<ClocheNotificationsComponent>;
  let moi: Record<string, jest.Mock>;
  let direct$: Subject<NotificationDto>;
  let router: { navigateByUrl: jest.Mock };

  const N1: NotificationDto = { id: 'n1', type: 'BON_SOUMIS', titre: 'Bon soumis', message: 'BS-2026-0001', lue: false, lien: '/admin/stock-v2/controle-mouvements/bons-sortie/b1' };
  const N2: NotificationDto = { id: 'n2', type: 'BON_VALIDE', titre: 'Bon validé', message: 'BE-2026-0002', lue: true };

  const el = (id: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);
  const tous = (id: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));

  beforeEach(async () => {
    direct$ = new Subject<NotificationDto>();
    router = { navigateByUrl: jest.fn() };
    moi = {
      compterMesNotificationsNonLues: jest.fn().mockReturnValue(of({ nombre: 1 })),
      listerMesNotifications: jest.fn().mockReturnValue(of({ content: [N1, N2], totalElements: 2 })),
      marquerNotificationLue: jest.fn().mockReturnValue(of({ ...N1, lue: true })),
      marquerToutesNotificationsLues: jest.fn().mockReturnValue(of({ marquees: 1 })),
    };
    await TestBed.configureTestingModule({
      imports: [ClocheNotificationsComponent],
      providers: [
        NotificationsService,
        { provide: MoiService, useValue: moi },
        { provide: WebsocketService, useValue: { onNotifications: () => direct$.asObservable() } },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ClocheNotificationsComponent);
    fixture.detectChanges();
  });

  it('affiche le nombre de non lues au chargement', () => {
    expect(el('cloche-nombre')?.textContent?.trim()).toBe('1');
  });

  it('ouvre le panneau et liste les dernières notifications', () => {
    el('cloche-notifications')!.click();
    fixture.detectChanges();

    expect(moi['listerMesNotifications']).toHaveBeenCalledWith({ nonLues: false, page: 0, size: 20 });
    const lignes = tous('cloche-notification');
    expect(lignes.length).toBe(2);
    expect(lignes[0].getAttribute('data-lue')).toBe('non');
    expect(lignes[1].getAttribute('data-lue')).toBe('oui');
  });

  it('clic sur une non lue : marquée lue, compteur décrémenté, navigation vers le lien', () => {
    el('cloche-notifications')!.click();
    fixture.detectChanges();

    tous('cloche-notification')[0].click();
    fixture.detectChanges();

    expect(moi['marquerNotificationLue']).toHaveBeenCalledWith({ id: 'n1' });
    expect(el('cloche-nombre')).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith(N1.lien);
  });

  it('clic sur une notification déjà lue : pas d’appel serveur', () => {
    el('cloche-notifications')!.click();
    fixture.detectChanges();

    tous('cloche-notification')[1].click();

    expect(moi['marquerNotificationLue']).not.toHaveBeenCalled();
  });

  it('tout lu : toutes marquées, pastille effacée', () => {
    el('cloche-notifications')!.click();
    fixture.detectChanges();

    el('cloche-tout-lu')!.click();
    fixture.detectChanges();

    expect(moi['marquerToutesNotificationsLues']).toHaveBeenCalled();
    expect(el('cloche-nombre')).toBeNull();
    expect(tous('cloche-notification').every(l => l.getAttribute('data-lue') === 'oui')).toBe(true);
  });

  it('notification reçue en direct : ajoutée en tête et comptée, une seule fois', () => {
    const N3: NotificationDto = { id: 'n3', type: 'ALERTE_TERRAIN_OUVERTE', titre: 'Alerte', lue: false };
    direct$.next(N3);
    direct$.next(N3);
    fixture.detectChanges();

    expect(el('cloche-nombre')?.textContent?.trim()).toBe('2');
    expect(TestBed.inject(NotificationsService).liste().map(n => n.id)).toEqual(['n3']);
  });
});
