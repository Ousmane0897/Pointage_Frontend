import { Component } from '@angular/core';
import { SidebarComponent } from "../sidebar/sidebar.component";
import { HeaderComponent } from '../header/header.component';

/**
 * Coquille de l'espace d'administration : en-tête et sidebar. La seule sortie de routeur
 * est celle de la sidebar ({@code <main data-testid="contenu">}) ; une seconde sortie ici
 * rendait chaque écran deux fois, avec ses appels d'API en double.
 */
@Component({
    selector: 'app-admin',
    imports: [
        HeaderComponent,
        SidebarComponent
    ],
    templateUrl: './admin.component.html',
    styleUrl: './admin.component.scss'
})
export class AdminComponent {

}
