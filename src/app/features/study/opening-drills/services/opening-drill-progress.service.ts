import { Injectable, PLATFORM_ID, inject, signal, effect } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AuthService } from '../../../../core/services/auth.service';
import { StudyChapter } from '../../models/study.model';
import { OpeningDrillProgress } from '../solve/models/opening-drill.model';

const STORAGE_KEY_PREFIX = 'von_opening_drill_progress_v1_';

/**
 * Persists chapter-level opening drill progress locally in `localStorage`.
 *
 * WHY: Allows players on both web and offline/mobile builds to stop on any chapter
 *      and resume from that chapter when reopening the app without backend coupling.
 *
 * ALTERNATIVES CONSIDERED:
 * - Backend database sync via Laravel API: Deferred to keep persistence zero-latency
 *   and uniformly functional in offline Capacitor builds.
 *
 * ASSUMPTIONS/EDGE CASES:
 * - Scopes saved progress per user identity (`uid || id || 'guest'`).
 * - Matches resumed chapters by `chapterId` first, falling back to clamped `chapterIndex`
 *   if chapters were edited or deleted since the previous session.
 */
@Injectable({
  providedIn: 'root',
})
export class OpeningDrillProgressService {
  private platformId = inject(PLATFORM_ID);
  private authService = inject(AuthService);

  private loadedScope: string | null = null;

  /**
   * Reactive map of `studyId -> OpeningDrillProgress` for the active user scope.
   */
  readonly progressMap = signal<Record<string, OpeningDrillProgress>>({});

  constructor() {
    if (this.canUseStorage()) {
      this.loadFromStorage(this.getCurrentScope());
    }

    effect(() => {
      const scope = this.getCurrentScope();
      if (this.loadedScope !== scope) {
        this.loadFromStorage(scope);
      }
    });
  }

  /**
   * Returns saved progress for a given repertoire study, or `null` if none exists.
   */
  getProgress(studyId: string | number): OpeningDrillProgress | null {
    this.ensureScopeLoaded();
    return this.progressMap()[String(studyId)] ?? null;
  }

  /**
   * Saves or updates an active `'in_progress'` checkpoint at the specified chapter.
   */
  saveChapterProgress(
    studyId: string | number,
    chapter: StudyChapter,
    chapterIndex: number,
    totalChapters: number
  ): void {
    this.ensureScopeLoaded();
    const key = String(studyId);
    const entry: OpeningDrillProgress = {
      studyId: key,
      chapterId: chapter.id,
      chapterIndex,
      chapterName: chapter.name,
      totalChapters,
      status: 'in_progress',
      updatedAt: Date.now(),
    };

    const next = { ...this.progressMap(), [key]: entry };
    this.commitMap(next);
  }

  /**
   * Marks the repertoire drill as `'completed'` once all chapters have been finished.
   */
  markCompleted(studyId: string | number, chapters: StudyChapter[]): void {
    this.ensureScopeLoaded();
    const key = String(studyId);
    const lastIndex = Math.max(0, chapters.length - 1);
    const lastChapter = chapters[lastIndex];

    const entry: OpeningDrillProgress = {
      studyId: key,
      chapterId: lastChapter?.id ?? 0,
      chapterIndex: lastIndex,
      chapterName: lastChapter?.name ?? '',
      totalChapters: chapters.length,
      status: 'completed',
      updatedAt: Date.now(),
    };

    const next = { ...this.progressMap(), [key]: entry };
    this.commitMap(next);
  }

  /**
   * Removes saved progress for a repertoire (e.g., when explicitly restarting from Chapter 1).
   */
  clearProgress(studyId: string | number): void {
    this.ensureScopeLoaded();
    const key = String(studyId);
    const current = this.progressMap();
    if (!(key in current)) return;

    const next = { ...current };
    delete next[key];
    this.commitMap(next);
  }

  /**
   * Resolves the chapter index to resume at when opening a repertoire.
   *
   * ASSUMPTIONS/EDGE CASES:
   * - Completed repertoires start fresh at index `0`.
   * - If the saved `chapterId` still exists (even if reordered), resumes on that exact chapter.
   * - If the saved chapter was deleted, falls back to a clamped `chapterIndex`.
   */
  resolveResumeChapterIndex(studyId: string | number, chapters: StudyChapter[]): number {
    if (chapters.length === 0) return 0;

    const progress = this.getProgress(studyId);
    if (!progress || progress.status === 'completed') {
      return 0;
    }

    const byId = chapters.findIndex(c => String(c.id) === String(progress.chapterId));
    if (byId !== -1) {
      return byId;
    }

    return Math.min(Math.max(0, progress.chapterIndex), chapters.length - 1);
  }

  private getCurrentScope(): string {
    const user = this.authService.currentUser();
    return String(user?.uid || user?.id || 'guest');
  }

  private canUseStorage(): boolean {
    return isPlatformBrowser(this.platformId) && typeof window !== 'undefined' && !!window.localStorage;
  }

  private ensureScopeLoaded(): void {
    const scope = this.getCurrentScope();
    if (this.loadedScope !== scope) {
      this.loadFromStorage(scope);
    }
  }

  private loadFromStorage(scope: string): void {
    this.loadedScope = scope;
    if (!this.canUseStorage()) {
      this.progressMap.set({});
      return;
    }

    try {
      const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${scope}`);
      if (!raw) {
        this.progressMap.set({});
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        this.progressMap.set(parsed as Record<string, OpeningDrillProgress>);
      } else {
        this.progressMap.set({});
      }
    } catch {
      this.progressMap.set({});
    }
  }

  private commitMap(next: Record<string, OpeningDrillProgress>): void {
    this.progressMap.set(next);
    if (!this.canUseStorage()) return;

    const scope = this.getCurrentScope();
    this.loadedScope = scope;
    try {
      window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${scope}`, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode errors so drilling stays unblocked.
    }
  }
}
