import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { OpeningDrillComponent } from './opening-drill.component';
import { StudyService } from '../../services/study.service';
import { OpeningDrillProgressService } from '../services/opening-drill-progress.service';
import { AudioService } from '../../../../core/services/audio.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Study, StudyChapter } from '../../models/study.model';

function makeChapter(id: number, name: string, order: number): StudyChapter {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
  return {
    id,
    study_id: 10,
    name,
    initial_fen: startFen,
    current_fen: startFen,
    orientation: 'white',
    moves: [
      {
        san: 'e4',
        uci: 'e2e4',
        fen: afterE4,
        ply: 1,
        variations: [],
      } as any,
    ],
    order,
    created_at: '',
    updated_at: '',
  };
}

describe('OpeningDrillComponent progress persistence', () => {
  let progressService: OpeningDrillProgressService;
  let studyMock: Study;
  let getStudyRawSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    window.localStorage.clear();
    if (typeof globalThis.ResizeObserver === 'undefined') {
      (globalThis as any).ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }

    studyMock = {
      id: 10,
      name: 'Sicilian Repertoire',
      visibility: 'public',
      engine_visibility: 'everyone',
      export_visibility: 'everyone',
      category: 'opening_repertoire',
      user_id: 1,
      owner: { id: 1, name: 'Coach' },
      chapters_count: 3,
      chapters: [
        makeChapter(101, 'Chapter 1', 0),
        makeChapter(102, 'Chapter 2', 1),
        makeChapter(103, 'Chapter 3', 2),
      ],
      created_at: '',
      updated_at: '',
    };

    getStudyRawSpy = vi.fn().mockReturnValue(of({ data: studyMock }));

    TestBed.configureTestingModule({
      imports: [OpeningDrillComponent],
      providers: [
        OpeningDrillProgressService,
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 1, uid: 'user-1' }) },
        },
        {
          provide: StudyService,
          useValue: { getStudyRaw: getStudyRawSpy },
        },
        {
          provide: AudioService,
          useValue: {
            playNotification: vi.fn(),
            playMoveSound: vi.fn(),
          },
        },
        {
          provide: ToastService,
          useValue: { show: vi.fn() },
        },
        {
          provide: Router,
          useValue: { navigate: vi.fn() },
        },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: '10' })) },
        },
      ],
    });

    progressService = TestBed.inject(OpeningDrillProgressService);
  });

  it('resumes directly on the saved chapter when reopening the repertoire', () => {
    progressService.saveChapterProgress(10, studyMock.chapters![1], 1, 3);

    const fixture = TestBed.createComponent(OpeningDrillComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.currentChapterIndex()).toBe(1);
    expect(component.currentChapter()?.id).toBe(102);
  });

  it('saves chapter progress when making a move and clears it on restartRepertoire', () => {
    const fixture = TestBed.createComponent(OpeningDrillComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.currentChapterIndex()).toBe(0);
    expect(progressService.getProgress(10)).toBeNull();

    component.onStudentMove({
      move: { san: 'e4', from: 'e2', to: 'e4' },
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
    });

    const saved = progressService.getProgress(10);
    expect(saved?.status).toBe('in_progress');
    expect(saved?.chapterId).toBe(101);
    expect(saved?.chapterIndex).toBe(0);

    component.restartRepertoire();
    expect(component.currentChapterIndex()).toBe(0);
    expect(component.hasMadeMove()).toBe(false);
    expect(progressService.getProgress(10)).toBeNull();
  });

  it('saves progress when advancing to the next chapter and marks completed at the end', () => {
    const fixture = TestBed.createComponent(OpeningDrillComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;

    component.advanceDrill();
    expect(component.currentChapterIndex()).toBe(1);
    expect(progressService.getProgress(10)?.chapterId).toBe(102);

    component.advanceDrill();
    expect(component.currentChapterIndex()).toBe(2);
    expect(progressService.getProgress(10)?.chapterId).toBe(103);

    component.advanceDrill();
    expect(component.viewState()).toBe('success');
    expect(progressService.getProgress(10)?.status).toBe('completed');
  });

  it('starts from a selected chapter, continues through remaining chapters, and restarts at Chapter 1', () => {
    const fixture = TestBed.createComponent(OpeningDrillComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;

    component.selectStartingChapter(1);
    expect(component.currentChapterIndex()).toBe(1);
    expect(component.currentChapter()?.id).toBe(102);
    expect(progressService.getProgress(10)?.chapterId).toBe(102);

    component.advanceDrill();
    expect(component.currentChapterIndex()).toBe(2);
    expect(component.currentChapter()?.id).toBe(103);

    component.advanceDrill();
    expect(component.viewState()).toBe('success');
    expect(progressService.getProgress(10)?.status).toBe('completed');

    component.restartRepertoire();
    expect(component.viewState()).toBe('active');
    expect(component.currentChapterIndex()).toBe(0);
    expect(progressService.getProgress(10)).toBeNull();
  });

  it('renders the starting chapter selector and removes accuracy/mistake metrics from sidebar and summary', () => {
    const fixture = TestBed.createComponent(OpeningDrillComponent);
    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    expect(hostEl.textContent).toContain('Start from chapter');
    expect(hostEl.textContent).toContain('1. Chapter 1');
    expect(hostEl.textContent).toContain('Variations');
    expect(hostEl.textContent).not.toContain('Accuracy');

    const component = fixture.componentInstance;
    component.selectStartingChapter(2);
    fixture.detectChanges();
    expect(hostEl.textContent).toContain('3. Chapter 3');
    expect(hostEl.textContent).toContain('3 of 3');

    component.advanceDrill();
    fixture.detectChanges();
    expect(component.viewState()).toBe('success');
    expect(hostEl.textContent).not.toContain('Accuracy');
    expect(hostEl.textContent).not.toContain('Mistakes');
  });
});
