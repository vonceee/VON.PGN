import { inject, Injectable, signal, computed, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { tap, catchError, map, of, finalize } from 'rxjs';
import { Router } from '@angular/router';
import { UserService } from './user.service';
import { AudioService } from './audio.service';
import { BoardThemeService } from './board-theme.service';
import { environment } from '../../../environments/environment';

export interface AuthResponse {
  message: string;
  access_token: string;
  token_type: string;
  user: any;
}

interface LoginCredentials {
  email?: string | null;
  password?: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private userService = inject(UserService);
  private audioService = inject(AudioService);
  private boardThemeService = inject(BoardThemeService);
  private platformId = inject(PLATFORM_ID);

  private apiUrl = environment.apiUrl;
  private tokenKey = 'chess_auth_token';

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  currentUser = signal<any | null>(null);
  isAuthenticated = computed(() => this.currentUser() !== null);
  isAdmin = computed(() => this.currentUser()?.is_admin === true);


  unverifiedEmail = signal<string | null>(null);

  /** false while the initial token->profile restore is in-flight */
  isInitialized = signal(false);

  private lastCredentials: LoginCredentials | null = null;

  initAuth() {
    if ((environment as any).offlineMode) {
      const offlineUser = {
        id: 1,
        uid: 'local-offline-user',
        name: 'Offline Player',
        email: 'offline@vonchess.local',
        email_verified_at: new Date().toISOString(),
        preferences: {
          soundEnabled: true,
          soundTheme: 'standard',
          boardStyle: 'brown',
          pieceStyle: 'cburnett',
        },
      };
      this.currentUser.set(offlineUser);
      this.userService.currentUser.set(offlineUser as any);
      this.isInitialized.set(true);
      return of(offlineUser);
    }

    // Skip initialization on server - only run in browser
    if (!this.isBrowser) {
      this.isInitialized.set(true);
      return of(null);
    }

    const token = this.getToken();

    if (!token) {
      this.isInitialized.set(true);
      return of(null);
    }

    // Restore cached profile immediately so the user appears logged in
    // while the API refresh happens in the background.
    const cached = this.userService.getCachedProfile();
    if (cached) {
      this.currentUser.set(cached);
      this.userService.currentUser.set(cached);
      if (cached.preferences?.soundEnabled !== undefined) {
        this.audioService.soundEnabled.set(cached.preferences.soundEnabled);
      }
      if (cached.preferences?.soundTheme) {
        this.audioService.soundTheme.set(cached.preferences.soundTheme as any);
      }
      if (cached.preferences?.boardStyle) {
        this.boardThemeService.boardTheme.set(cached.preferences.boardStyle as any);
      }
      if (cached.preferences?.pieceStyle) {
        this.boardThemeService.pieceSet.set(cached.preferences.pieceStyle as any);
      }
    }

    return this.userService.loadMyProfile().pipe(
      tap({
        next: (res) => {
          if (res && res.data) {
            this.currentUser.set(res.data);
            if (res.data.preferences?.soundEnabled !== undefined) {
              this.audioService.soundEnabled.set(res.data.preferences.soundEnabled);
            }
            if (res.data.preferences?.soundTheme) {
              this.audioService.soundTheme.set(res.data.preferences.soundTheme as any);
            }
            if (res.data.preferences?.boardStyle) {
              this.boardThemeService.boardTheme.set(res.data.preferences.boardStyle as any);
            }
            if (res.data.preferences?.pieceStyle) {
              this.boardThemeService.pieceSet.set(res.data.preferences.pieceStyle as any);
            }
          }
        },
        error: () => {
          // Only clear auth if there was no cached profile to fall back on.
          if (!cached) {
            this.clearAuthWithoutRedirect();
          }
        },
      }),
      catchError(() => {
        if (!cached) {
          this.clearAuthWithoutRedirect();
        }
        return of(null);
      }),
      finalize(() => {
        this.isInitialized.set(true);
      }),
    );
  }

  register(data: any) {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/register`, data)
      .pipe(tap((response) => this.handleAuthentication(response)));
  }

  login(credentials: any) {
    this.lastCredentials = credentials;
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/login`, credentials)
      .pipe(tap((response) => this.handleAuthentication(response)));
  }

  logout() {
    this.http
      .post(
        `${this.apiUrl}/logout`,
        {},
        {
          headers: { Authorization: `Bearer ${this.getToken()}` },
        },
      )
      .subscribe({
        next: () => this.clearAuth(),
        error: () => this.clearAuth(),
      });
  }

  private handleAuthentication(response: AuthResponse) {
    if (this.isBrowser) {
      localStorage.setItem(this.tokenKey, response.access_token);
    }

    if (response.user && !response.user.email_verified_at) {
      this.unverifiedEmail.set(response.user.email);
      this.currentUser.set(null);
      this.userService.currentUser.set(null);
      this.userService.clearCachedProfile();
      this.router.navigate(['/verify-email']);
      return;
    }

    this.currentUser.set(response.user);
    this.userService.currentUser.set(response.user);
    this.userService.cacheProfile(response.user);
    this.router.navigate(['/profile']);
  }

  clearAuth() {
    this.clearAuthWithoutRedirect();
    this.router.navigate(['/login']);
  }

  clearAuthWithoutRedirect() {
    if (this.isBrowser) {
      localStorage.removeItem(this.tokenKey);
    }
    this.currentUser.set(null);
    this.unverifiedEmail.set(null);
    this.userService.currentUser.set(null);
    this.userService.clearCachedProfile();
  }

  public getToken(): string | null {
    if (this.isBrowser) {
      return localStorage.getItem(this.tokenKey);
    }
    return null;
  }

  retryLogin() {
    if (!this.lastCredentials) {
      this.router.navigate(['/login']);
      return of(null as any);
    }
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/login`, this.lastCredentials)
      .pipe(tap((response) => this.handleAuthentication(response)));
  }

  resendVerificationEmail() {
    return this.http.post<{ message: string }>(
      `${this.apiUrl}/email/verification-notification`,
      {},
      {
        headers: { Authorization: `Bearer ${this.getToken()}` },
      }
    );
  }

  updateEmail(email: string) {
    return this.http.put<{ message: string, user: any }>(
      `${this.apiUrl}/email/update`,
      { email },
      {
        headers: { Authorization: `Bearer ${this.getToken()}` },
      }
    ).pipe(
      tap(response => {
        if (response.user && response.user.email) {
          this.unverifiedEmail.set(response.user.email);
        }
      })
    );
  }

  sendPasswordResetLink(email: string) {
    return this.http.post<{ message: string }>(`${this.apiUrl}/forgot-password`, { email });
  }

  resetPassword(data: any) {
    return this.http.post<{ message: string }>(`${this.apiUrl}/reset-password`, data);
  }

}
