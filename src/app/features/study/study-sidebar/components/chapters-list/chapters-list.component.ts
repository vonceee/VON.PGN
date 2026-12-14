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
  chaptersExportRequested = output<number[]>();
  addChapterClicked = output<void>();
  membersClicked = output<void>();
  settingsClicked = output<void>();

  // Multi-select deletion / export state
  selectionMode = signal<'delete' | 'export' | null>(null);
  isSelectionMode = computed(() => this.selectionMode() !== null);
  selectedChapterIds = signal<Set<number>>(new Set());
  private lastAnchorChapterId: number | null = null;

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
  canBulkExport = computed(() => this.selectedCount() > 0 && this.isExportAllowed());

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

      const mode = this.selectionMode();
      if (
        (mode === 'delete' && (!this.canEdit() || this.isOfflineMode || chapters.length <= 1)) ||
        (mode === 'export' && (!this.isExportAllowed() || chapters.length === 0))
      ) {
        this.selectionMode.set(null);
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

  onRowClick(event: MouseEvent | KeyboardEvent, chap: StudyChapter) {
    if (this.isSelectionMode()) {
      this.handleSelectionClick(event, chap);
      return;
    }
    this.selectChapter(chap);
  }

  onCheckboxClick(event: MouseEvent, chap: StudyChapter) {
    event.stopPropagation();
    if (this.isSelectionMode()) {
      this.handleSelectionClick(event, chap);
    }
  }

  onRowKeydown(event: KeyboardEvent, chap: StudyChapter) {
    if (event.key === ' ') {
      event.preventDefault();
    }
    this.onRowClick(event, chap);
  }

  toggleSelectionMode(mode: 'delete' | 'export' = 'delete') {
    if (mode === 'delete' && (!this.canEdit() || this.isOfflineMode || this.totalChapters() <= 1)) return;
    if (mode === 'export' && (!this.isExportAllowed() || this.totalChapters() === 0)) return;

    if (this.selectionMode() === mode) {
      this.exitSelectionMode();
    } else {
      this.selectedChapterIds.set(new Set());
      this.lastAnchorChapterId = null;
      this.selectionMode.set(mode);
    }
  }

  exitSelectionMode() {
    this.selectionMode.set(null);
    this.selectedChapterIds.set(new Set());
    this.lastAnchorChapterId = null;
  }

  isChapterSelected(chapterId: number): boolean {
    return this.selectedChapterIds().has(chapterId);
  }

  /**
   * Handles additive toggle (plain or Ctrl/Cmd+Click) and range selection (Shift+Click) in selection mode.
   */
  private handleSelectionClick(event: MouseEvent | KeyboardEvent, chap: StudyChapter) {
    if (event.shiftKey) {
      this.selectRangeTo(chap.id);
      return;
    }

    // Plain click or Ctrl/Cmd+Click toggles the chapter and updates the Shift+Click anchor.
    this.toggleChapterSelection(chap.id);
    this.lastAnchorChapterId = chap.id;
  }

  private selectRangeTo(targetChapterId: number) {
    const chapters = this.allChapters();
    const targetIdx = chapters.findIndex(c => c.id === targetChapterId);
    if (targetIdx === -1) return;

    const anchorIdx = this.lastAnchorChapterId !== null
      ? chapters.findIndex(c => c.id === this.lastAnchorChapterId)
      : -1;

    if (anchorIdx === -1) {
      this.selectedChapterIds.update(set => {
        const next = new Set(set);
        next.add(targetChapterId);
        return next;
      });
      this.lastAnchorChapterId = targetChapterId;
      return;
    }

    const start = Math.min(anchorIdx, targetIdx);
    const end = Math.max(anchorIdx, targetIdx);
    this.selectedChapterIds.update(set => {
      const next = new Set(set);
      for (let i = start; i <= end; i++) {
        next.add(chapters[i].id);
      }
      return next;
    });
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
    this.lastAnchorChapterId = null;
  }

  toggleSelectAll() {
    if (this.allChaptersSelected()) {
      this.clearSelection();
    } else {
      this.selectedChapterIds.set(new Set(this.allChapters().map(c => c.id)));
      this.lastAnchorChapterId = null;
    }
  }

  requestBulkDelete() {
    if (!this.canBulkDelete()) return;
    this.chaptersDeleteRequested.emit(Array.from(this.selectedChapterIds()));
  }

  requestBulkExport() {
    if (!this.canBulkExport()) return;
    const ids = Array.from(this.selectedChapterIds());
    this.exitSelectionMode();
    this.chaptersExportRequested.emit(ids);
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
