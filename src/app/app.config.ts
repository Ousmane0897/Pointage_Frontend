import { ApplicationConfig, importProvidersFrom, inject, LOCALE_ID, PLATFORM_ID, provideAppInitializer } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { provideRouter } from '@angular/router';
import { provideClientHydration } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideToastr } from 'ngx-toastr';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { routes } from './app.routes';
import { AuthInterceptor } from './auth.interceptor';
import { NgxSpinnerModule } from 'ngx-spinner';
import { NgxMatTimepickerModule } from 'ngx-mat-timepicker';
import { CalendarModule, DateAdapter } from 'angular-calendar';
import { adapterFactory } from 'angular-calendar/date-adapters/date-fns';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { LucideIconsProvider } from './lucide-icons';
import { ApiConfiguration } from './api/api-configuration';
import { environment } from '../environments/environment';
import { LoginService } from './services/login.service';
import { InactiviteService } from './services/inactivite.service';

// ✅ Ajout pour activer le format français
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(),
    provideRouter(routes),
    provideClientHydration(),
    importProvidersFrom(NgxMatTimepickerModule.setLocale('fr-FR')),
    importProvidersFrom(NgxSpinnerModule),
    provideAnimations(),
    importProvidersFrom(
      CalendarModule.forRoot({
        provide: DateAdapter,
        useFactory: adapterFactory,
      })
    ),
    { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' },  // ✅ Material en FR
    { provide: LOCALE_ID, useValue: 'fr-FR' },        // ✅ DatePipe en FR
    provideHttpClient(withInterceptorsFromDi()),
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthInterceptor,
      multi: true,
    },
    LucideIconsProvider,
    // Client généré (ng-openapi-gen, 1g) : chemins du contrat en `/api/...`, racine = l'API sans `/api`.
    {
      provide: ApiConfiguration,
      useFactory: () => Object.assign(new ApiConfiguration(), { rootUrl: environment.apiUrl.replace(/\/api\/?$/, '') }),
    },
    // Reprise de session (1g) : le jeton d'accès ne vit qu'en mémoire ; au chargement de la page,
    // le cookie de rafraîchissement en redonne un, puis les droits sont lus. Navigateur seulement.
    provideAppInitializer(() => {
      if (!isPlatformBrowser(inject(PLATFORM_ID))) {
        return Promise.resolve();
      }
      const login = inject(LoginService);
      inject(InactiviteService).demarrer();
      return firstValueFrom(login.reprendreSession()).then(() => undefined);
    }),
    provideToastr({
      timeOut: 4000,
      positionClass: 'toast-top-right',
      preventDuplicates: true,
      progressBar: true,
      progressAnimation: 'decreasing',
    }),
  ],
};
