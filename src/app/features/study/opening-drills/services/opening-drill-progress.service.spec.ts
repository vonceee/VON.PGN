import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { OpeningDrillProgressService } from './opening-drill-progress.service';
import { AuthService } from '../../../../core/services/auth.service';
import { StudyChapter } from '../../models/study.model';

function makeChapter(id: number, name: string, order = 0): StudyChapter {
  return {
    id,
    study_id: 42,
    name,
    initial_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    current_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    moves: [],
    order,
    created_at: '',
    updated_at: '',
  };
}

describe('OpeningDrillProgressService', () => {
  let service: OpeningDrillProgressService;
  let currentUserSignal: ReturnType<typeof signal<any | null>>;

  beforeEach(() => {
    window.localStorage.clear();
    currentUserSignal = signal<any | null>({ id: 7, uid: 'user-7' });

    TestBed.configureTestingModule({
      providers: [
        OpeningDrillProgressService,
        {
          provide: AuthService,
          useValue: { currentUser: currentUserSignal },
        },
      ],
    });

    service = TestBed.inject(OpeningDrillProgressService);
  });

  it('saves and restores chapter progress across service instances', () => {
    const ch2 = makeChapter(102, 'Najdorf 6.Bg5', 1);
    service.saveChapterProgress(42, ch2, 1, 5);

    const saved = service.getProgress(42);
    expect(saved).toBeTruthy();
    expect(saved?.chapterId).toBe(102);
    expect(saved?.chapterIndex).toBe(1);
    expect(saved?.status).toBe('in_progress');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        OpeningDrillProgressService,
        {
          provide: AuthService,
          useValue: { currentUser: currentUserSignal },
        },
      ],
    });
    const reloadedService = TestBed.inject(OpeningDrillProgressService);
    expect(reloadedService.getProgress(42)?.chapterId).toBe(102);
  });

  it('resolves resume chapter by chapterId even when chapters are reordered', () => {
    const ch1 = makeChapter(101, 'Chapter 1', 0);
    const ch2 = makeChapter(102, 'Chapter 2', 1);
    const ch3 = makeChapter(103, 'Chapter 3', 2);

    service.saveChapterProgress(42, ch2, 1, 3);

    // Reorder: new chapter inserted before ch2
    const reordered = [makeChapter(100, 'Intro', 0), ch1, ch2, ch3];
    expect(service.resolveResumeChapterIndex(42, reordered)).toBe(2);
  });

  it('falls back to clamped chapterIndex if saved chapter was deleted', () => {
    const ch3 = makeChapter(103, 'Chapter 3', 2);
    service.saveChapterProgress(42, ch3, 2, 3);

    const shortened = [makeChapter(101, 'Chapter 1', 0), makeChapter(102, 'Chapter 2', 1)];
    expect(service.resolveResumeChapterIndex(42, shortened)).toBe(1);
  });

  it('marks repertoire completed and resumes from chapter 0 when reopened', () => {
    const chapters = [makeChapter(101, 'C1', 0), makeChapter(102, 'C2', 1)];
    service.saveChapterProgress(42, chapters[1], 1, 2);
    service.markCompleted(42, chapters);

    const progress = service.getProgress(42);
    expect(progress?.status).toBe('completed');
    expect(service.resolveResumeChapterIndex(42, chapters)).toBe(0);
  });

  it('clears progress when explicitly reset', () => {
    const ch2 = makeChapter(102, 'Chapter 2', 1);
    service.saveChapterProgress(42, ch2, 1, 2);
    expect(service.getProgress(42)).toBeTruthy();

    service.clearProgress(42);
    expect(service.getProgress(42)).toBeNull();
  });

  it('isolates progress by user scope', () => {
    const ch2 = makeChapter(102, 'Chapter 2', 1);
    service.saveChapterProgress(42, ch2, 1, 2);
    expect(service.getProgress(42)).toBeTruthy();

    currentUserSignal.set({ id: 99, uid: 'user-99' });
    expect(service.getProgress(42)).toBeNull();

    currentUserSignal.set({ id: 7, uid: 'user-7' });
    expect(service.getProgress(42)?.chapterId).toBe(102);
  });

  it('handles corrupted localStorage data gracefully', () => {
    window.localStorage.setItem('von_opening_drill_progress_v1_user-7', '{not-valid-json');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        OpeningDrillProgressService,
        {
          provide: AuthService,
          useValue: { currentUser: currentUserSignal },
        },
      ],
    });
    const freshService = TestBed.inject(OpeningDrillProgressService);
    expect(freshService.getProgress(42)).toBeNull();
    warnSpy.mockRestore();
  });
});
