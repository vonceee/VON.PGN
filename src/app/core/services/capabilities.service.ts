import { Injectable, inject, PLATFORM_ID, computed } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class CapabilitiesService {
  private platformId = inject(PLATFORM_ID);

  /**
   * Fundamental platform and runtime states
   */
  readonly isOfflineMode = computed(() => environment.offlineMode);
  readonly isMobileApp = computed(() => environment.isMobile);
  readonly isNativePlatform = computed(() => isPlatformBrowser(this.platformId) && Capacitor.isNativePlatform());

  /**
   * Intent-driven UI & Feature capabilities
   */
  readonly canSyncToCloud = computed(() => !this.isOfflineMode());
  readonly hasMultiplayerLobby = computed(() => !this.isOfflineMode());
  readonly hasCommunityStudies = computed(() => !this.isOfflineMode());
  readonly hasMainNavigation = computed(() => !this.isOfflineMode());
  readonly hasFooter = computed(() => !this.isOfflineMode());
  readonly requiresBackendHealthCheck = computed(() => !this.isOfflineMode());
  readonly hasOnlineMatchmaking = computed(() => !this.isOfflineMode());
}

