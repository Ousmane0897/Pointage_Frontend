import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { NgxSpinnerComponent } from 'ngx-spinner';

/**
 * Racine de l'application. La session est reprise avant le premier écran par
 * `provideAppInitializer` (`app.config.ts`, lot 1 / 1g) : plus de jeton dans le `localStorage`.
 */
@Component({
    selector: 'app-root',
    imports: [
        CommonModule,
        RouterModule,
        NgxSpinnerComponent
    ],
    templateUrl: './app.component.html',
    styleUrl: './app.component.scss'
})
export class AppComponent {
}
