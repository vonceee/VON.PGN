import { Component, OnInit, signal, computed, inject, ChangeDetectionStrategy, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Dialog } from '@angular/cdk/dialog';
import { TacticsService, WoodpeckerSession } from '../../services/tactics.service';
import { CreateWoodpeckerDialogComponent } from '../dialogs/create-woodpecker-dialog/create-woodpecker-dialog.component';
import { FloatingCursorContainerDirective } from '@shared/directives';
import { FloatingCursorComponent, TextInputComponent } from '@shared/ui';

@Component({
  selector: 'app-woodpecker-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    TextInputComponent,
    FloatingCursorContainerDirective,
    FloatingCursorComponent,
  ],
  templateUrl: './woodpecker-dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WoodpeckerDashboardComponent implements OnInit {
  private tacticsService = inject(TacticsService);
  private platformId = inject(PLATFORM_ID);
  private dialog = inject(Dialog);

  activeTab = signal<'active' | 'completed'>('active');
  searchQuery = signal<string>('');

  sessions = signal<WoodpeckerSession[]>([]);

  activeSessions = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const active = this.sessions().filter(s => s.status === 'active');
    if (!query) return active;
    return active.filter(s =>
      s.name.toLowerCase().includes(query) ||
      (s.theme && s.theme.toLowerCase().includes(query)) ||
      this.getThemeDisplayName(s.theme).toLowerCase().includes(query)
    );
  });

  completedSessions = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const completed = this.sessions().filter(s => s.status !== 'active');
    if (!query) return completed;
    return completed.filter(s =>
      s.name.toLowerCase().includes(query) ||
      (s.theme && s.theme.toLowerCase().includes(query)) ||
      this.getThemeDisplayName(s.theme).toLowerCase().includes(query)
    );
  });

  isLoading = signal<boolean>(true);
  sessionToAbandon = signal<number | null>(null);
  sessionToDelete = signal<number | null>(null);

  clearSearch() {
    this.searchQuery.set('');
  }

  openCreateSessionDialog() {
    const dialogRef = this.dialog.open(CreateWoodpeckerDialogComponent, {
      width: '450px',
      maxWidth: '95vw',
      backdropClass: ['bg-black/50'],
    });

    dialogRef.closed.subscribe((created) => {
      if (created) {
        this.loadSessions();
      }
    });
  }

  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.loadSessions();
    }
  }

  loadSessions() {
    this.isLoading.set(true);
    this.tacticsService.getWoodpeckerSessions().subscribe({
      next: (res) => {
        this.sessions.set(res.data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }

  abandonSession(id: number, event: Event) {
    event.stopPropagation();
    event.preventDefault();
    this.sessionToAbandon.set(id);
  }

  cancelAbandon() {
    this.sessionToAbandon.set(null);
  }

  confirmAbandon(id: number) {
    this.tacticsService.abandonWoodpeckerSession(id).subscribe({
      next: () => {
        this.sessionToAbandon.set(null);
        this.loadSessions();
      },
      error: () => {
        this.sessionToAbandon.set(null);
      }
    });
  }

  deleteSession(id: number, event: Event) {
    event.stopPropagation();
    event.preventDefault();
    this.sessionToDelete.set(id);
  }

  cancelDelete() {
    this.sessionToDelete.set(null);
  }

  confirmDelete(id: number) {
    this.tacticsService.deleteWoodpeckerSession(id).subscribe({
      next: () => {
        this.sessionToDelete.set(null);
        this.loadSessions();
      },
      error: () => {
        this.sessionToDelete.set(null);
      }
    });
  }

  getThemeDisplayName(theme: string | null): string {
    if (!theme || theme === 'mix') return 'Recommended Mix';
    // Format camelCase to Title Case
    return theme
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (str) => str.toUpperCase());
  }

  formatTime(seconds: number): string {
    if (!seconds) return '0s';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hrs > 0) {
      return `${hrs}h ${mins}m`;
    }
    if (mins > 0) {
      return `${mins}m ${secs}s`;
    }
    return `${secs}s`;
  }

  getOverallAccuracy(session: WoodpeckerSession): number {
    const activeCycle = session.cycles?.find(c => c.cycle_number === session.current_cycle_number);
    if (!activeCycle || activeCycle.total_solved === 0) return 0;
    return Math.round((activeCycle.total_correct / activeCycle.total_solved) * 100);
  }

  getProgressPercentage(session: WoodpeckerSession): number {
    const activeCycle = session.cycles?.find(c => c.cycle_number === session.current_cycle_number);
    if (!activeCycle) return 0;
    return Math.round((activeCycle.current_puzzle_index / session.total_puzzles) * 100);
  }

  getCycleAccuracy(cycle: any): number {
    if (!cycle || cycle.total_solved === 0) return 0;
    return Math.round((cycle.total_correct / cycle.total_solved) * 100);
  }

  getMissingCycles(session: WoodpeckerSession): number[] {
    const cyclesCount = session.cycles?.length ?? 0;
    const missing: number[] = [];
    for (let i = cyclesCount + 1; i <= 4; i++) {
      missing.push(i);
    }
    return missing;
  }
}
