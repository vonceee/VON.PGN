import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { PresenceService } from '../../core/services/presence.service';
import { FloatingCursorContainerDirective } from '@shared/directives';
import { FloatingCursorComponent } from '@shared/ui';
import { HeroSectionComponent } from './components/hero-section/hero-section.component';

/**
 * Landing Page Component for VON.CHESS.
 */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    FloatingCursorContainerDirective,
    FloatingCursorComponent,
    HeroSectionComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex-1 flex flex-col w-full',
  },
})
export class HomeComponent implements OnInit, OnDestroy {
  public readonly presenceService = inject(PresenceService);

  ngOnInit(): void {
    this.presenceService.subscribeToSiteStats();
  }

  ngOnDestroy(): void {
    this.presenceService.unsubscribeFromSiteStats();
  }
}
