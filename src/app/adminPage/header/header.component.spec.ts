import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { EMPTY, of } from 'rxjs';
import { HeaderComponent } from './header.component';
import { NotificationsService } from '../../services/notifications.service';

/**
 * En-tête : rotation des phrases et cloche des notifications (1k). Minuteries simulées de Jest :
 * dans cet environnement, `fakeAsync`/`tick` ne pilote pas le `setInterval` lancé hors zone, d'où
 * l'exclusion de ce spec avant 1k.
 */
describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;

  beforeEach(async () => {
    jest.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [{
        // Cloche (1k) : service simulé, ni HTTP ni WebSocket dans ce test.
        provide: NotificationsService,
        useValue: { nonLues: signal(0), liste: signal([]), compter: () => of(0), enDirect: () => EMPTY },
      }],
    }).compileComponents();

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('commence par la première phrase', () => {
    expect(component.currentIndex).toBe(0);
    expect(component.currentSentence).toBe(component.sentences[0]);
  });

  it('change de phrase toutes les 3 secondes et revient au début', () => {
    jest.advanceTimersByTime(2999);
    expect(component.currentIndex).toBe(0);

    jest.advanceTimersByTime(1);
    expect(component.currentSentence).toBe(component.sentences[1]);

    jest.advanceTimersByTime(3000);
    expect(component.currentSentence).toBe(component.sentences[2]);

    jest.advanceTimersByTime(3000);
    expect(component.currentIndex).toBe(0);
    expect(component.currentSentence).toBe(component.sentences[0]);
  });

  it('affiche la phrase courante et la cloche des notifications', () => {
    jest.advanceTimersByTime(3000);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent?.trim()).toBe(component.sentences[1]);
    expect(element.querySelector('app-cloche-notifications')).not.toBeNull();
  });

  it('arrête la rotation à la destruction', () => {
    fixture.destroy();
    jest.advanceTimersByTime(9000);
    expect(component.currentIndex).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
  });
});
