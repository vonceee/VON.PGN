import { Component, inject, signal, computed } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { Header, FooterComponent } from '@shared/layout';
import { LayoutService } from '../../../../core/services/layout.service';
import { CommonModule } from '@angular/common';
import { filter } from 'rxjs/operators';
import { BughouseQueueComponent } from '../../../../features/bughouse/components/bughouse-queue/bughouse-queue.component';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, Header, FooterComponent, CommonModule, BughouseQueueComponent],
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
  public isOfflineMode = (environment as any).offlineMode;
  public currentUrl = signal('');

  public isStudyWorkspace = computed(() => {
    const url = this.currentUrl();
    return url.startsWith('/study/') && url !== '/study';
  });

  constructor() {
    this.currentUrl.set(this.router.url);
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
