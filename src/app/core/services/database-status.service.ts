import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CapabilitiesService } from './capabilities.service';
import { environment } from '../../../environments/environment';

/**
 * Monitors and maintains the database connectivity status (e.g. Supabase connection).
 * 
 * WHY: Provides a dedicated reactive signal for database-level outage overlays.
 */
@Injectable({
  providedIn: 'root'
})
export class DatabaseStatusService {
  private platformId = inject(PLATFORM_ID);
  private capabilities = inject(CapabilitiesService);

  isOffline = signal<boolean>(false);

  /**
   * Sets the database offline status.
   */
  setOffline(isOffline: boolean): void {
    if (isOffline !== this.isOffline()) {
      this.isOffline.set(isOffline);
    }
  }

  /**
   * Fires non-blocking health pings to wake sleeping backend containers on initial browser load.
   * Uses native fetch() so cold-boot errors/timeouts do not trigger httpErrorInterceptor.
   */
  wakeBackendServices(): void {
    if (
      !isPlatformBrowser(this.platformId) ||
      !this.capabilities.requiresBackendHealthCheck() ||
      typeof fetch !== 'function'
    ) {
      return;
    }

    const targets = [
      environment.apiUrl ? `${environment.apiUrl}/ping` : null,
      environment.chessMicroserviceUrl ? `${environment.chessMicroserviceUrl}/ping` : null,
    ].filter((url): url is string => Boolean(url));

    for (const url of targets) {
      fetch(url, { method: 'GET', cache: 'no-store' }).catch(() => {
        // Ignore cold-boot timeouts or network errors; this is a best-effort wake-up ping.
      });
    }
  }
}
