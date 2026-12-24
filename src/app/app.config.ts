import {
  ApplicationConfig,
  Injectable,
  provideBrowserGlobalErrorListeners,
  provideAppInitializer,
  inject,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, TitleStrategy, RouterStateSnapshot, withComponentInputBinding, withPreloading, PreloadAllModules } from '@angular/router';
import { provideHttpClient, withInterceptors, withFetch } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth-interceptor';
import { httpErrorInterceptor } from './core/interceptors/http-error-interceptor';
import { loadingInterceptor } from './core/interceptors/loading.interceptor';
import { AuthService } from './core/services/auth.service';
import { provideClientHydration, Title, withEventReplay } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { importProvidersFrom } from '@angular/core';
import { DialogModule } from '@angular/cdk/dialog';
import { OverlayModule } from '@angular/cdk/overlay';
import { environment } from '../environments/environment';
import { STUDY_REPOSITORY } from './features/study/models/study-repository.interface';
import { StudyApiService } from './features/study/services/study-api.service';
import { OfflineStudyService } from './core/services/offline-study.service';

@Injectable({ providedIn: 'root' })
export class BlankTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(_routerState: RouterStateSnapshot): void {
    this.title.setTitle('\u2800');
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      ...(environment.offlineMode ? [] : [withPreloading(PreloadAllModules)])
    ),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, httpErrorInterceptor, loadingInterceptor])),
    provideAppInitializer(() => {
      const authService = inject(AuthService);
      // initAuth() returns an Observable; Angular subscribes and waits for it to complete before the first route is activated.
      return authService.initAuth();
    }),
    ...(environment.offlineMode ? [] : [provideClientHydration(withEventReplay())]),
    provideAnimations(),
    importProvidersFrom(DialogModule, OverlayModule),
    {
      provide: STUDY_REPOSITORY,
      useFactory: () => (environment.offlineMode ? inject(OfflineStudyService) : inject(StudyApiService)),
    },
    {
      provide: TitleStrategy,
      useClass: BlankTitleStrategy,
    },
  ],
};
