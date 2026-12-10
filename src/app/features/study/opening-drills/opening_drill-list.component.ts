import { Component, inject, signal, computed, OnInit, ChangeDetectionStrategy, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { StudyService } from '../services/study.service';
import { OpeningDrillProgressService } from './services/opening-drill-progress.service';
import { ToastService } from '../../../core/services/toast.service';
import { Study } from '../models/study.model';
import { ChessBoardComponent } from '@shared/chess';
import type { Key } from 'chessground/types';
import { provideIcons } from '@ng-icons/core';
import { heroPlay } from '@ng-icons/heroicons/outline';

import { FloatingCursorContainerDirective, FloatingCursorTriggerDirective } from '@shared/directives';
import { FloatingCursorComponent, SelectComponent, SelectItem, TextInputComponent } from '@shared/ui';

@Component({
  selector: 'app-opening-drill-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ChessBoardComponent,
    FloatingCursorContainerDirective,
    FloatingCursorTriggerDirective,
    FloatingCursorComponent,
    SelectComponent,
    TextInputComponent,
  ],
  templateUrl: './opening_drill-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      heroPlay
    })
  ]
})
export class OpeningDrillListComponent implements OnInit {
  private studyService = inject(StudyService);
  private drillProgressService = inject(OpeningDrillProgressService);
  private toastService = inject(ToastService);
  private platformId = inject(PLATFORM_ID);

  isLoading = signal(false);

  // Selection list
  openingRepertoires = signal<Study[]>([]);
  searchQuery = signal('');
  colorFilter = signal<'all' | 'white' | 'black'>('all');
  progressMap = this.drillProgressService.progressMap;

  readonly colorOptions: SelectItem<'all' | 'white' | 'black'>[] = [
    { label: 'All colors', value: 'all' },
    { label: 'White', value: 'white' },
    { label: 'Black', value: 'black' },
  ];

  hasActiveFilters = computed(() =>
    this.searchQuery().trim().length > 0 || this.colorFilter() !== 'all'
  );

  filteredRepertoires = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const color = this.colorFilter();
    return this.openingRepertoires().filter(s => {
      const matchesQuery = !q || s.name.toLowerCase().includes(q);
      const matchesColor = color === 'all' || (s.orientation || 'white') === color;
      return matchesQuery && matchesColor;
    });
  });

  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.fetchRepertoires();
    }
  }

  fetchRepertoires() {
    this.isLoading.set(true);
    this.studyService.getStudies(true, 'opening_repertoire', false, undefined, undefined).subscribe({
      next: (res) => {
        const studiesList = res.data || [];
        const filtered = studiesList.filter((s: Study) => s.category === 'opening_repertoire');
        this.openingRepertoires.set(filtered);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to fetch studies list:', err);
        this.toastService.show('Failed to load repertoires.', 'error');
        this.isLoading.set(false);
      }
    });
  }

  clearSearch() {
    this.searchQuery.set('');
  }

  clearFilters() {
    this.searchQuery.set('');
    this.colorFilter.set('all');
  }

  getStudyProgress(study: Study): {
    status: 'in_progress' | 'completed';
    currentChapter: number;
    totalChapters: number;
    percent: number;
  } | null {
    const progress = this.progressMap()[String(study.id)];
    if (!progress) return null;

    const totalChapters = study.chapters_count || progress.totalChapters || 1;
    const currentChapter = Math.min(progress.chapterIndex + 1, totalChapters);
    const percent = progress.status === 'completed'
      ? 100
      : Math.round((currentChapter / totalChapters) * 100);

    return {
      status: progress.status,
      currentChapter,
      totalChapters,
      percent,
    };
  }

  getCursorLabel(study: Study): string {
    return this.getStudyProgress(study)?.status === 'in_progress' ? 'Continue' : 'Practice';
  }

  getStudyFinalPosition(study: Study): { fen: string; lastMove: Key[] | null } {
    let lastMove: Key[] | null = null;
    const uci = study.preview_last_move;
    if (uci && uci.length >= 4) {
      lastMove = [uci.substring(0, 2) as Key, uci.substring(2, 4) as Key];
    }

    return {
      fen: study.preview_fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      lastMove
    };
  }
}
