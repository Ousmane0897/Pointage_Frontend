import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { NotificationDto } from '../../api/models/notification-dto';
import { NotificationsService } from '../../services/notifications.service';

/**
 * Cloche de l'en-tête (lot 1 / 1k, D14) : pastille des non lues, panneau des dernières
 * notifications, « marquer lu » au clic (puis navigation vers le lien), « tout lu ».
 * Les nouvelles notifications arrivent en direct sur `/user/queue/notifications`.
 */
@Component({
  selector: 'app-cloche-notifications',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <button type="button" data-testid="cloche-notifications" (click)="basculer()"
        [attr.aria-label]="'Notifications, ' + service.nonLues() + ' non lue(s)'"
        class="relative p-2 rounded-full hover:bg-gray-100 text-gray-700">
        <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24"
          stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0a3 3 0 11-6 0" />
        </svg>
        <span *ngIf="service.nonLues() > 0" data-testid="cloche-nombre"
          class="absolute -top-0.5 -right-0.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-red-600 text-white text-xs
                 flex items-center justify-center">
          {{ service.nonLues() > 99 ? '99+' : service.nonLues() }}
        </span>
      </button>

      <div *ngIf="ouvert()" data-testid="cloche-panneau"
        class="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white rounded-lg shadow-xl border border-gray-200 z-50 text-left">
        <div class="flex items-center justify-between px-4 py-2 border-b">
          <span class="font-semibold text-gray-800">Notifications</span>
          <button type="button" data-testid="cloche-tout-lu" (click)="toutLu()"
            [disabled]="service.nonLues() === 0"
            class="text-sm text-blue-700 hover:underline disabled:text-gray-400 disabled:no-underline">
            Tout marquer comme lu
          </button>
        </div>
        <p *ngIf="service.liste().length === 0" class="px-4 py-6 text-sm text-gray-500 text-center">
          Aucune notification.
        </p>
        <ul>
          <li *ngFor="let n of service.liste(); trackBy: parId">
            <button type="button" data-testid="cloche-notification" (click)="ouvrir(n)"
              [attr.data-lue]="n.lue ? 'oui' : 'non'"
              class="w-full px-4 py-3 border-b hover:bg-gray-50 text-left"
              [class.bg-amber-50]="!n.lue">
              <span class="block text-sm" [class.font-semibold]="!n.lue">{{ n.titre }}</span>
              <span class="block text-xs text-gray-600">{{ n.message }}</span>
              <span class="block text-xs text-gray-400 mt-1">{{ n.creeLe | date: 'dd/MM/yyyy HH:mm' }}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  `,
})
export class ClocheNotificationsComponent implements OnInit {

  readonly service = inject(NotificationsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly ouvert = signal(false);

  ngOnInit(): void {
    this.service.compter().subscribe({ error: () => undefined });
    this.service.enDirect().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  basculer(): void {
    const ouvrir = !this.ouvert();
    this.ouvert.set(ouvrir);
    if (ouvrir) {
      this.service.charger().subscribe({ error: () => undefined });
    }
  }

  ouvrir(n: NotificationDto): void {
    const suite = () => {
      this.ouvert.set(false);
      if (n.lien) {
        this.router.navigateByUrl(n.lien);
      }
    };
    if (n.lue || !n.id) {
      suite();
      return;
    }
    this.service.marquerLue(n.id).subscribe({ next: suite, error: suite });
  }

  toutLu(): void {
    this.service.toutLu().subscribe({ error: () => undefined });
  }

  parId(_: number, n: NotificationDto): string | undefined {
    return n.id;
  }
}
