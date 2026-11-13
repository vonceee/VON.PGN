import { Injectable, inject, PLATFORM_ID, NgZone } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { OfflineStudyService } from './offline-study.service';
import { ToastService } from './toast.service';

@Injectable({
  providedIn: 'root',
})
export class MobileDeviceService {
  private platformId = inject(PLATFORM_ID);
  private router = inject(Router);
  private ngZone = inject(NgZone);
  private offlineStudyService = inject(OfflineStudyService);
  private toastService = inject(ToastService);

  get isNative(): boolean {
    return isPlatformBrowser(this.platformId) && Capacitor.isNativePlatform();
  }

  async init(): Promise<void> {
    if (!this.isNative) return;

    try {
      // 1. Status Bar styling (Style.Light gives dark text/icons for white background)
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#FFFFFF' });
      await StatusBar.setOverlaysWebView({ overlay: false });
    } catch (e) {
      console.warn('[MobileDeviceService] StatusBar init error:', e);
    }

    try {
      // 2. Hardware Back Button handling on Android
      await App.addListener('backButton', ({ canGoBack }) => {
        this.ngZone.run(() => {
          const currentUrl = this.router.url;
          if (currentUrl.startsWith('/study/') && currentUrl !== '/study') {
            this.router.navigate(['/study']);
          } else if (canGoBack) {
            window.history.back();
          } else {
            App.exitApp();
          }
        });
      });
    } catch (e) {
      console.warn('[MobileDeviceService] BackButton listener error:', e);
    }

    // 3. Check for native PGN bridge (cold launch from File Explorer)
    try {
      const nativeBridge = (window as any).NativePgnBridge;
      if (nativeBridge && typeof nativeBridge.getPendingPgn === 'function') {
        const pendingPgn = nativeBridge.getPendingPgn();
        const pendingName = nativeBridge.getPendingFileName?.() || 'Imported Study';
        if (pendingPgn) {
          this.handleIncomingPgn(pendingName, pendingPgn);
        }
      }
    } catch (e) {
      console.warn('[MobileDeviceService] Error checking NativePgnBridge:', e);
    }

    // 4. Listen for native PGN opened events (warm launch / app already running)
    window.addEventListener('nativePgnOpened', (event: any) => {
      this.ngZone.run(() => {
        const detail = event?.detail;
        if (detail?.pgn) {
          this.handleIncomingPgn(detail.name || 'Imported Study', detail.pgn);
        }
      });
    });
  }

  private handleIncomingPgn(name: string, pgn: string): void {
    if (!pgn || !pgn.trim()) return;

    let cleanName = name ? name.replace(/\.pgn$/i, '').replace(/[-_]/g, ' ').trim() : '';
    if (!cleanName) {
      cleanName = 'Imported Study';
    }

    this.toastService.show(`Importing "${cleanName}"...`);

    this.offlineStudyService.createStudy(
      cleanName,
      '',
      'private',
      'general',
      'white',
      pgn
    ).subscribe({
      next: (res) => {
        const count = res.data.chapters_count || res.data.chapters?.length || 1;
        this.toastService.show(`Imported "${res.data.name}" (${count} ${count === 1 ? 'game' : 'games'})`, 'success');
        this.ngZone.run(() => {
          this.router.navigate(['/study', res.data.id]);
        });
      },
      error: (err) => {
        console.error('[MobileDeviceService] Failed to import PGN:', err);
        this.toastService.show('Failed to import PGN file', 'error');
      },
    });
  }

  async hapticMove(): Promise<void> {
    if (!this.isNative) return;
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch (e) {
      console.warn('[MobileDeviceService] Haptic move error:', e);
    }
  }

  async hapticCapture(): Promise<void> {
    if (!this.isNative) return;
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } catch (e) {
      console.warn('[MobileDeviceService] Haptic capture error:', e);
    }
  }

  async hapticCheck(): Promise<void> {
    if (!this.isNative) return;
    try {
      await Haptics.notification({ type: NotificationType.Warning });
    } catch (e) {
      console.warn('[MobileDeviceService] Haptic check error:', e);
    }
  }

  async keepAwake(): Promise<void> {
    if (!this.isNative) return;
    try {
      await KeepAwake.keepAwake();
    } catch (e) {
      console.warn('[MobileDeviceService] KeepAwake error:', e);
    }
  }

  async allowSleep(): Promise<void> {
    if (!this.isNative) return;
    try {
      await KeepAwake.allowSleep();
    } catch (e) {
      console.warn('[MobileDeviceService] AllowSleep error:', e);
    }
  }
}

