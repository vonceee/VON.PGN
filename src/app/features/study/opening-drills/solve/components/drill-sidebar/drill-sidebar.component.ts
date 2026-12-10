import { Component, input, output, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { heroPause, heroArrowPath } from '@ng-icons/heroicons/outline';
import { SelectComponent, SelectItem } from '@shared/ui';
import { Study, StudyChapter } from '../../../../models/study.model';
import { MistakeAlert } from '../../models/opening-drill.model';

/**
 * Sidebar diagnostics, status readouts, and control panel for active opening drills.
 * 
 * WHY: Decouples active drill metrics and controls from the main board orchestrator,
 *      maintaining an isolated OnPush rendering boundary.
 */
@Component({
  selector: 'app-drill-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule, NgIconComponent, SelectComponent],
  templateUrl: './drill-sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      heroPause,
      heroArrowPath,
    }),
  ],
  host: {
    class: 'block lg:my-auto',
  },
})
export class DrillSidebarComponent {
  selectedStudy = input<Study | null>(null);
  chapters = input<StudyChapter[]>([]);
  currentPathIndex = input.required<number>();
  totalPaths = input.required<number>();
  currentChapterIndex = input.required<number>();
  totalChapters = input.required<number>();
  lastMistake = input<MistakeAlert | null>(null);
  canRestart = input<boolean>(false);

  pause = output<void>();
  restart = output<void>();
  chapterSelect = output<number>();

  chapterOptions = computed<SelectItem<number>[]>(() =>
    this.chapters().map((chapter, index) => ({
      label: `${index + 1}. ${chapter.name}`,
      value: index,
    }))
  );

  chapterProgressPercent = computed(() => {
    const total = this.totalChapters();
    if (total === 0) return 0;
    return ((this.currentChapterIndex() + 1) / total) * 100;
  });

  onChapterSelected(item: SelectItem<number>): void {
    if (typeof item.value !== 'number' || item.value === this.currentChapterIndex()) {
      return;
    }
    this.chapterSelect.emit(item.value);
  }
}
