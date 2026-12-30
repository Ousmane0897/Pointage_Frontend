import { CommonModule } from '@angular/common';
import { Component, DestroyRef, NgZone, OnInit, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ClocheNotificationsComponent } from './cloche-notifications.component';

@Component({
    selector: 'app-header',
    imports: [
        CommonModule,
        RouterModule,
        ClocheNotificationsComponent
    ],
    templateUrl: './header.component.html',
    styleUrl: './header.component.scss'
})
export class HeaderComponent implements OnInit{

  sentences: string[] = [
    'Cleanic SARL',
    'Le reflet de votre image de marque',
    "Plus de 10 ans d'expérience"
    
  ];

  currentIndex = 0;
  currentSentence = '';

  private readonly destroyRef = inject(DestroyRef);

  constructor(private zone: NgZone) {}

  ngOnInit(): void {
    this.currentSentence = this.sentences[0];

    this.zone.runOutsideAngular(() => {
      // Minuterie arrêtée à la destruction de l'en-tête (elle tournait jusque-là sans fin).
      const minuterie = setInterval(() => {
        this.zone.run(() => {
          this.currentIndex = (this.currentIndex + 1) % this.sentences.length;
          this.currentSentence = this.sentences[this.currentIndex];
        });
      }, 3000);
      this.destroyRef.onDestroy(() => clearInterval(minuterie));
    });
  }

}
