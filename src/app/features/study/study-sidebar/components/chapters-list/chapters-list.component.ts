import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  effect
} from '@angular/core';
import {
  CdkDragDrop,
  CdkDrag,
  CdkDropList,
  CdkDragHandle,
  moveItemInArray
} from '@angular/cdk/drag-drop';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { heroCog6ToothSolid, heroArrowDownTraySolid, heroUsersSolid, heroTrashSolid } from '@ng-icons/heroicons/solid';
import { Study, StudyChapter } from '../../../models/study.model';
import { environment } from '../../../../../../environments/environment';

@Component({
  selector: 'app-study-chapters-list',
  standalone: true,
  imports: [NgIconComponent, CdkDropList, CdkDrag, CdkDragHandle],
  providers: [provideIcons({ heroCog6ToothSolid, heroArrowDownTraySolid, heroUsersSolid, heroTrashSolid })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chapters-list.component.html',
  styleUrl: './chapters-list.component.css'
})
export class ChaptersListComponent {
  isOfflineMode = (environment as any).offlineMode;

  // Inputs
  study = input.required<Study | null>();
  currentChapter = input.required<StudyChapter | null>();
  canEdit = input.required<boolean>();
  isExportAllowed = input<boolean>(true);
  isOwner = input<boolean>(false);
  isDeletingChapters = input<boolean>(false);

  // Outputs
  chapterSelected = output<StudyChapter>();
  chapterEditClicked = output<{ event: MouseEvent; chapter: StudyChapter }>();
  chaptersReordered = output<StudyChapter[]>();
  chaptersDeleteRequested = output<number[]>();
  addChapterClicked = output<void>();
  exportClicked = output<void>();
  membersClicked = output<void>();
  settingsClicked = output<void>();

  // Multi-select deletion state
  isSelectionMode = signal(false);
  selectedChapterIds = signal<Set<number>>(new Set());

  // Pagination Constants & State
  readonly PAGE_SIZE = 64;
  readonly Math = Math;

  currentPage = signal(1);
  private lastSeenChapterId: number | null = null;

  // Computed Chapter Collections
  allChapters = computed(() => this.study()?.chapters || []);
  totalChapters = computed(() => this.allChapters().length);
  totalPages = computed(() => Math.max(1, Math.ceil(this.totalChapters() / this.PAGE_SIZE)));
  selectedCount = computed(() => this.selectedChapterIds().size);
  allChaptersSelected = computed(() => this.totalChapters() > 0 && this.selectedCount() >= this.totalChapters());
  canBulkDelete = computed(() => this.selectedCount() > 0 && !this.allChaptersSelected() && !this.isDeletingChapters());

  pageOffset = computed(() => (this.currentPage() - 1) * this.PAGE_SIZE);

  paginatedChapters = computed(() => {
    const start = this.pageOffset();
    return this.allChapters().slice(start, start + this.PAGE_SIZE);
  });

  constructor() {
    effect(() => {
      const cur = this.currentChapter();
      const currentId = cur ? Number(cur.id) : null;
      if (currentId !== null && currentId !== this.lastSeenChapterId) {
        this.lastSeenChapterId = currentId;
        const idx = this.allChapters().findIndex(c => Number(c.id) === currentId);
        if (idx !== -1) {
          const targetPage = Math.floor(idx / this.PAGE_SIZE) + 1;
          if (targetPage !== this.currentPage()) {
            this.currentPage.set(targetPage);
          }
        }
      }
    });

    effect(() => {
      const maxPages = this.totalPages();
      if (this.currentPage() > maxPages) {
        this.currentPage.set(maxPages);
      }
    });

    effect(() => {
      const chapters = this.allChapters();
      const validIds = new Set(chapters.map(c => Number(c.id)));

      if (!this.canEdit() || this.isOfflineMode || chapters.length <= 1) {
        if (this.isSelectionMode()) {
          this.isSelectionMode.set(false);
        }
        if (this.selectedChapterIds().size > 0) {
          this.selectedChapterIds.set(new Set());
        }
        return;
      }

      const currentSelected = this.selectedChapterIds();
      if (currentSelected.size > 0) {
        let changed = false;
        const filtered = new Set<number>();
        currentSelected.forEach(id => {
          if (validIds.has(Number(id))) {
            filtered.add(id);
          } else {
            changed = true;
          }
        });
        if (changed) {
          this.selectedChapterIds.set(filtered);
        }
      }
    });
  }

  selectChapter(chap: StudyChapter) {
    this.chapterSelected.emit(chap);
  }

  onRowClick(chap: StudyChapter) {
    if (this.isSelectionMode()) {
      this.toggleChapterSelection(chap.id);
      return;
    }
    this.selectChapter(chap);
  }

  onRowKeydown(event: KeyboardEvent, chap: StudyChapter) {
    if (event.key === ' ') {
      event.preventDefault();
    }
    this.onRowClick(chap);
  }

  toggleSelectionMode() {
    if (!this.canEdit() || this.isOfflineMode || this.totalChapters() <= 1) return;
    if (this.isSelectionMode()) {
      this.exitSelectionMode();
    } else {
      this.selectedChapterIds.set(new Set());
      this.isSelectionMode.set(true);
    }
  }

  exitSelectionMode() {
    this.isSelectionMode.set(false);
    this.selectedChapterIds.set(new Set());
  }

  isChapterSelected(chapterId: number): boolean {
    return this.selectedChapterIds().has(chapterId);
  }

  toggleChapterSelection(chapterId: number) {
    this.selectedChapterIds.update(set => {
      const next = new Set(set);
      if (next.has(chapterId)) {
        next.delete(chapterId);
      } else {
        next.add(chapterId);
      }
      return next;
    });
  }

  clearSelection() {
    this.selectedChapterIds.set(new Set());
  }

  requestBulkDelete() {
    if (!this.canBulkDelete()) return;
    this.chaptersDeleteRequested.emit(Array.from(this.selectedChapterIds()));
  }

  onEditChapter(event: MouseEvent, chap: StudyChapter) {
    this.chapterEditClicked.emit({ event, chapter: chap });
  }

  onDrop(event: CdkDragDrop<StudyChapter[]>) {
    if (event.previousIndex === event.currentIndex) {
      return;
    }

    const chapters = [...this.allChapters()];
    const fromIndex = this.pageOffset() + event.previousIndex;
    const toIndex = this.pageOffset() + event.currentIndex;

    moveItemInArray(chapters, fromIndex, toIndex);
    this.chaptersReordered.emit(chapters);
  }

  prevPage() {
    if (this.currentPage() > 1) {
      this.currentPage.update(p => p - 1);
    }
  }

  nextPage() {
    if (this.currentPage() < this.totalPages()) {
      this.currentPage.update(p => p + 1);
    }
  }

  goToPage(page: number) {
    const target = Math.max(1, Math.min(page, this.totalPages()));
    this.currentPage.set(target);
  }
}
