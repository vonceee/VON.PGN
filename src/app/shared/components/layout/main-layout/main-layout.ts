import { Component, inject, signal, computed } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { Header, FooterComponent } from '@shared/layout';
import { LayoutService } from '../../../../core/services/layout.service';
import { CapabilitiesService } from '../../../../core/services/capabilities.service';
import { CommonModule } from '@angular/common';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, Header, FooterComponent, CommonModule],
  templateUrl: './main-layout.html',
  styles: [
    `
      :host {
        display: block;
        height: 100%;
        width: 100%;
      }
    `,
  ],
})
export class MainLayoutComponent {
  public layoutService = inject(LayoutService);
  private router = inject(Router);
  public showFooter = signal(true);
  public capabilities = inject(CapabilitiesService);
  public isOfflineMode = this.capabilities.isOfflineMode();
  public currentUrl = signal('');

  public isStudyWorkspace = computed(() => {
    const url = this.currentUrl();
    return url.startsWith('/study/') && url !== '/study' && url !== '/study/drills';
  });

  constructor() {
    this.currentUrl.set(this.router.url.split('?')[0].split('#')[0]);
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        const url = event.urlAfterRedirects.split('?')[0].split('#')[0];
        this.currentUrl.set(url);
        const isHome = url === '/' || url === '/home';
        this.showFooter.set(isHome);
      });
  }
}
