import { Component, inject, signal, computed, ViewChild, OnInit, OnDestroy, ChangeDetectionStrategy, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { StudyService } from '../../services/study.service';
import { OpeningDrillProgressService } from '../services/opening-drill-progress.service';
import { AudioService } from '../../../../core/services/audio.service';
import { ToastService } from '../../../../core/services/toast.service';
import { Study, StudyChapter, MoveNode } from '../../models/study.model';
import { buildTreeFromMoves } from '../../../../core/utils/chess-tree.utils';
import { ChessBoardComponent } from '@shared/chess';
import { MovePath, MistakeAlert } from './models/opening-drill.model';
import { DrillSidebarComponent, DrillSummaryComponent } from './components';

export type { MovePath, MistakeAlert } from './models/opening-drill.model';

@Component({
  selector: 'app-opening-drill',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ChessBoardComponent,
    DrillSidebarComponent,
    DrillSummaryComponent,
  ],
  templateUrl: './opening-drill.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'w-full h-full absolute inset-0 overflow-hidden block',
  },
})
export class OpeningDrillComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private studyService = inject(StudyService);
  private drillProgressService = inject(OpeningDrillProgressService);
  private audioService = inject(AudioService);
  private toastService = inject(ToastService);
  private platformId = inject(PLATFORM_ID);

  @ViewChild('board') boardComponent!: ChessBoardComponent;

  // View state: 'active' | 'success'
  viewState = signal<'active' | 'success'>('active');
  isLoading = signal(false);

  // Active training state
  selectedStudy = signal<Study | null>(null);
  chapters = signal<StudyChapter[]>([]);
  currentChapterIndex = signal(0);
  currentChapter = computed(() => {
    const list = this.chapters();
    const idx = this.currentChapterIndex();
    return list.length > 0 && idx < list.length ? list[idx] : null;
  });

  // Paths drilling
  drillPaths = signal<MovePath[]>([]);
  currentPathIndex = signal(0);
  currentPath = computed(() => {
    const paths = this.drillPaths();
    const idx = this.currentPathIndex();
    return paths.length > 0 && idx < paths.length ? paths[idx] : null;
  });

  // Move tracking inside the path
  currentIndex = signal(0);
  boardFen = signal('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  boardOrientation = signal<'white' | 'black'>('white');
  boardInteractive = signal(true);
  shakeBoard = signal(false);

  // Status updates
  drillStatusMessage = signal('Get ready to play!');
  drillStatusClass = signal<'info' | 'success' | 'error'>('info');

  // Interactive logs / list of moves played in current path
  movesDrilled = signal<{ san: string; playedBy: 'student' | 'opponent'; correct: boolean }[]>([]);

  // Mistake hint & restart state
  lastMistake = signal<MistakeAlert | null>(null);
  hasMadeMove = signal(false);

  // Opponent thinking & transition timers
  private opponentTimer: any;
  private advanceTimer: any;
  private startTimer: any;

  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.route.paramMap.subscribe(params => {
        const idStr = params.get('id');
        if (idStr) {
          this.loadRepertoire(idStr);
        }
      });
    }
  }

  ngOnDestroy() {
    this.clearTimers();
  }

  private clearTimers(): void {
    if (this.opponentTimer) {
      clearTimeout(this.opponentTimer);
      this.opponentTimer = null;
    }
    if (this.advanceTimer) {
      clearTimeout(this.advanceTimer);
      this.advanceTimer = null;
    }
    if (this.startTimer) {
      clearTimeout(this.startTimer);
      this.startTimer = null;
    }
  }

  loadRepertoire(studyId: string | number) {
    this.clearTimers();
    this.isLoading.set(true);
    this.lastMistake.set(null);

    this.studyService.getStudyRaw(studyId).subscribe({
      next: (res) => {
        const fullStudy = res.data;
        this.selectedStudy.set(fullStudy);

        const chaps = fullStudy.chapters || [];
        if (chaps.length === 0) {
          this.toastService.show('This study has no lines/chapters. Please create chapters first.', 'error');
          this.router.navigate(['/study/drills']);
          this.isLoading.set(false);
          return;
        }

        const resumeChapterIndex = this.drillProgressService.resolveResumeChapterIndex(fullStudy.id, chaps);

        // Initialize drilling
        this.chapters.set(chaps);
        this.currentChapterIndex.set(resumeChapterIndex);
        this.hasMadeMove.set(false);
        this.boardInteractive.set(true);

        this.startChapterDrill();
        this.viewState.set('active');
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to fetch study details:', err);
        this.toastService.show('Failed to load repertoire details.', 'error');
        this.router.navigate(['/study/drills']);
        this.isLoading.set(false);
      }
    });
  }

  // ── Step 2: Active Drilling Engine ──────────────────────────
  /**
   * Initializes and compiles the variation drilling parameters for the active repertoire chapter.
   * 
   * WHY: Triggers depth-first search (DFS) path compilation of all branches in the chapter's PGN tree,
   *      calibrates orientation to protect training perspective, and handles empty chapters gracefully.
   * 
   * EXPECTED INPUT/OUTPUT:
   * - Reads active chapter from `currentChapter()` computed signal.
   * - Side-effects: Sets `boardOrientation`, `drillPaths`, and schedules path initiation.
   * 
   * ASSUMPTIONS/EDGE CASES:
   * - Fallback to standard starting FEN if chapter's initial FEN is missing.
   * - If a chapter contains no moves or paths cannot be compiled, invokes `handleEmptyChapter()` to prevent visual freeze.
   */
  startChapterDrill() {
    const chapter = this.currentChapter();
    if (!chapter) {
      this.handleEmptyChapter();
      return;
    }

    console.log('[OpeningDrills] Starting Chapter Drill:', chapter.name);
    console.log('[OpeningDrills] Chapter Details - Initial FEN:', chapter.initial_fen, 'Current FEN:', chapter.current_fen);

    // CRITICAL: Auto-detects and locks board orientation strictly from chapter settings/PGN tags to preserve active drilling turn coordination and prevent user from playing opponent moves.
    let orientation: 'white' | 'black' = 'white';
    const pgnOrientation = chapter.pgn_tags?.['Orientation'] || chapter.pgn_tags?.['orientation'];
    if (pgnOrientation) {
      orientation = pgnOrientation.toLowerCase() === 'black' ? 'black' : 'white';
    } else {
      orientation = (chapter.orientation === 'black') ? 'black' : 'white';
    }
    this.boardOrientation.set(orientation);
    console.log('[OpeningDrills] Board orientation set to:', orientation);

    // Extract all paths using DFS variation recursive path compiler
    const rawMoves = chapter.moves;
    const initialFen = chapter.initial_fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    console.log('[OpeningDrills] Raw moves from database:', rawMoves);
    const parsedTree = buildTreeFromMoves(rawMoves, initialFen);
    console.log('[OpeningDrills] Parsed Moves Tree:', parsedTree);

    if (parsedTree.length === 0) {
      this.toastService.show(`Chapter "${chapter.name}" has no moves to drill yet.`, 'error');
      this.drillPaths.set([]);
      this.drillStatusMessage.set('No moves in this variation.');
      this.drillStatusClass.set('info');
      this.handleEmptyChapter();
      return;
    }

    const paths = this.compilePaths(parsedTree);
    console.log('[OpeningDrills] Compiled Paths:', paths);
    this.drillPaths.set(paths);
    this.currentPathIndex.set(0);

    if (paths.length === 0) {
      this.toastService.show(`Chapter "${chapter.name}" has no valid paths to drill.`, 'error');
      this.drillStatusMessage.set('Failed to compile variation branches.');
      this.handleEmptyChapter();
      return;
    }

    if (this.currentChapterIndex() > 0) {
      this.persistCurrentChapterProgress();
    }

    this.startPathDrill();
  }

  private persistCurrentChapterProgress(): void {
    const study = this.selectedStudy();
    const chapter = this.currentChapter();
    const chaptersList = this.chapters();
    if (!study || !chapter || chaptersList.length === 0) return;

    this.drillProgressService.saveChapterProgress(
      study.id,
      chapter,
      this.currentChapterIndex(),
      chaptersList.length
    );
  }

  private completeRepertoire(): void {
    const study = this.selectedStudy();
    if (study) {
      this.drillProgressService.markCompleted(study.id, this.chapters());
    }
    this.boardInteractive.set(false);
    this.viewState.set('success');
  }

  /**
   * Progresses the repertoire solve screen to the next available chapter, or launches the success view.
   * 
   * WHY: Prevents user blockage (stuck state) when encountering chapters without moves/paths.
   * 
   * EXPECTED INPUT/OUTPUT:
   * - Reads index bounds from `currentChapterIndex()` and chapters list.
   * - Side-effects: Increments indices, schedules new drill, or sets `viewState` to success.
   * 
   * ASSUMPTIONS/EDGE CASES:
   * - Uses a deferred `setTimeout` microtask callback to execute `startChapterDrill()` to bypass synchronous recursive stack overflows.
   */
  handleEmptyChapter() {
    const currentChapterIdx = this.currentChapterIndex();
    const chaptersList = this.chapters();

    if (currentChapterIdx + 1 < chaptersList.length) {
      this.currentChapterIndex.set(currentChapterIdx + 1);
      this.startTimer = setTimeout(() => {
        this.startTimer = null;
        this.startChapterDrill();
      }, 0);
    } else {
      // Repertoire finished!
      this.completeRepertoire();
    }
  }

  startPathDrill() {
    this.clearTimers();

    const path = this.currentPath();
    const chapter = this.currentChapter();
    if (!path || !chapter) return;

    const initialFen = chapter.initial_fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    console.log('[OpeningDrills] Starting Path Drill. Initial FEN to load:', initialFen);
    console.log('[OpeningDrills] Active Path Moves:', path.moves.map(m => m.san));

    this.boardFen.set(initialFen);
    this.currentIndex.set(0);
    this.movesDrilled.set([]);
    this.lastMistake.set(null);

    this.drillStatusMessage.set(`Variation ${this.currentPathIndex() + 1} of ${this.drillPaths().length}`);
    this.drillStatusClass.set('info');

    // Run drill turn controller
    this.startTimer = setTimeout(() => {
      this.startTimer = null;
      this.checkNextTurn();
    }, 300);
  }

  // ── Sequential Tree Path Compiler ──────────────────────────
  private compilePaths(nodes: MoveNode[], currentPath: MoveNode[] = []): MovePath[] {
    const paths: MovePath[] = [];
    const activePath = [...currentPath];

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      activePath.push(node);

      // If this node has variations branching off BEFORE this mainline continuation,
      // we must compile each variation branch.
      // Note: The variations branch off from the position BEFORE the current node.
      if (node.variations && node.variations.length > 0) {
        const prefixPath = activePath.slice(0, -1); // path up to parent FEN
        for (const variation of node.variations) {
          paths.push(...this.compilePaths(variation, prefixPath));
        }
      }

      // If we reach the end of this mainline list, it is a complete path
      if (i === nodes.length - 1) {
        paths.push({
          id: activePath.map(n => n.san).join('_') + '_' + Math.random().toString(36).substring(2, 7),
          moves: [...activePath]
        });
      }
    }

    return paths;
  }

  // ── State Machine: Turn Coordinator ────────────────────────
  private getMoveColor(node: MoveNode): 'white' | 'black' {
    if (!node.fen) return 'white';
    const parts = node.fen.split(' ');
    if (parts.length < 2) return 'white';
    const moveColor = parts[1] === 'b' ? 'white' : 'black';
    console.log(`[OpeningDrills] Move color check for ${node.san}: FEN turn: ${parts[1]} -> played by: ${moveColor}`);
    return moveColor;
  }

  checkNextTurn() {
    const path = this.currentPath();
    if (!path) return;

    const idx = this.currentIndex();
    console.log('[OpeningDrills] checkNextTurn - Current Move Index:', idx, 'Total Path Moves:', path.moves.length);

    if (idx >= path.moves.length) {
      console.log('[OpeningDrills] Path complete reached!');
      // Path complete!
      this.drillStatusMessage.set('Variation completed successfully!');
      this.drillStatusClass.set('success');
      this.audioService.playNotification();

      // Flash board border or show brief overlay, then load next variation path
      this.advanceTimer = setTimeout(() => {
        this.advanceTimer = null;
        this.advanceDrill();
      }, 1500);
      return;
    }

    const nextMove = path.moves[idx];
    const studentColor = this.boardOrientation().toLowerCase();
    const moveColor = this.getMoveColor(nextMove);

    console.log('[OpeningDrills] Next Target Move:', nextMove.san, 'Move Color:', moveColor, 'Student Color:', studentColor);

    if (moveColor === studentColor) {
      // Student's turn
      console.log('[OpeningDrills] Pausing for Student move input...');
      this.boardInteractive.set(true);
      this.drillStatusMessage.set(`Your turn! Play the correct move: ${studentColor === 'white' ? 'White' : 'Black'} to play.`);
      this.drillStatusClass.set('info');
    } else {
      // Opponent's turn (plays automatically)
      console.log('[OpeningDrills] Executing opponent automated move...');
      this.boardInteractive.set(false);
      this.drillStatusMessage.set('Opponent is thinking...');
      this.drillStatusClass.set('info');

      // Play move after 600ms delay
      this.opponentTimer = setTimeout(() => {
        console.log('[OpeningDrills] Opponent plays move:', nextMove.san, 'FEN:', nextMove.fen);
        this.boardFen.set(nextMove.fen);
        this.audioService.playMoveSound(nextMove.san);

        // Log opponent's move
        this.movesDrilled.update(list => [...list, { san: nextMove.san, playedBy: 'opponent', correct: true }]);

        this.currentIndex.set(idx + 1);
        this.checkNextTurn();
      }, 600);
    }
  }

  // ── Move Verification on Board Input ───────────────────────
  /**
   * Verifies a student's chess move submission against the active compiled path node.
   * 
   * WHY: Orchestrates active feedback, logs accuracy metrics, registers mistakes,
   *      and pops invalid chess.js entries immediately to preserve legal moves highlighting.
   * 
   * @param  event  Object containing chess.js transition data: { move: Move, fen: string }
   * 
   * ASSUMPTIONS/EDGE CASES:
   * - Fallback to chapter initial FEN if mistake occurs on the first move (idx === 0).
   * - TRADEOFF: Invokes `boardComponent.undoMove()` instead of visually resetting FEN.
   *   This removes the invalid entry from the chess.js engine, preventing illegal destination crashes.
   */
  onStudentMove(event: { move: any; fen: string }) {
    const path = this.currentPath();
    if (!path) return;

    const idx = this.currentIndex();
    const targetMove = path.moves[idx];

    this.hasMadeMove.set(true);

    const study = this.selectedStudy();
    const chapter = this.currentChapter();
    const existing = study ? this.drillProgressService.getProgress(study.id) : null;
    if (chapter && (existing?.status !== 'in_progress' || String(existing.chapterId) !== String(chapter.id))) {
      this.persistCurrentChapterProgress();
    }

    const playedSan = event.move.san;
    const playedUci = event.move.from + event.move.to;
    const targetSan = targetMove.san;
    const targetUci = targetMove.uci;

    const isCorrect = (playedSan.toLowerCase() === targetSan.toLowerCase()) ||
      (playedUci.toLowerCase() === targetUci.toLowerCase());

    if (isCorrect) {
      // Correct Move!
      this.audioService.playMoveSound(playedSan);
      this.lastMistake.set(null);

      // Update board FEN explicitly to sync
      this.boardFen.set(event.fen);

      this.movesDrilled.update(list => [...list, { san: playedSan, playedBy: 'student', correct: true }]);
      this.currentIndex.set(idx + 1);

      this.drillStatusMessage.set('Correct! Keep going.');
      this.drillStatusClass.set('success');

      this.checkNextTurn();
    } else {
      // Incorrect Move (Deviation)!
      this.audioService.playNotification(); // Warn/notify sound

      // Log incorrect attempt
      this.movesDrilled.update(list => [...list, { san: playedSan, playedBy: 'student', correct: false }]);

      this.drillStatusMessage.set(`Incorrect move ${playedSan}! Try again.`);
      this.drillStatusClass.set('error');

      if (study && chapter) {
        this.lastMistake.set({
          played: playedSan,
          correct: targetSan,
          studyId: study.id,
          chapterId: chapter.id,
          chapterName: chapter.name
        });
      }

      // TRADEOFF: Calls component-level undoMove() instead of visually re-setting FEN to pop invalid chess.js state entries, keeping board drag interactive.
      if (this.boardComponent) {
        this.boardComponent.undoMove();
      }
    }
  }

  // ── Step 4: Looping & Progression ───────────────────────────
  /**
   * Evaluates progression of variations, moving from branch to branch and chapter to chapter.
   * 
   * WHY: Coordinates the macro-level transition machine between lines and chapters.
   */
  advanceDrill() {
    const paths = this.drillPaths();
    const currentIdx = this.currentPathIndex();

    if (currentIdx + 1 < paths.length) {
      // Move to next branch in active chapter
      this.currentPathIndex.set(currentIdx + 1);
      this.startPathDrill();
    } else {
      // Chapter finished!
      const currentChapterIdx = this.currentChapterIndex();
      const chaptersList = this.chapters();

      if (currentChapterIdx + 1 < chaptersList.length) {
        this.currentChapterIndex.set(currentChapterIdx + 1);
        this.startChapterDrill();
      } else {
        // Repertoire finished!
        this.completeRepertoire();
      }
    }
  }

  // ── Reset Drilling / Back Action ────────────────────────────
  quitActiveDrill() {
    this.clearTimers();
    this.router.navigate(['/study/drills']);
  }

  /**
   * Jumps immediately to a user-selected starting chapter and continues drilling from there.
   */
  selectStartingChapter(chapterIndex: number) {
    const chaptersList = this.chapters();
    if (chapterIndex < 0 || chapterIndex >= chaptersList.length) {
      return;
    }

    this.clearTimers();
    const study = this.selectedStudy();
    if (study && chapterIndex === 0) {
      this.drillProgressService.clearProgress(study.id);
    }

    this.lastMistake.set(null);
    this.hasMadeMove.set(false);
    this.currentChapterIndex.set(chapterIndex);
    this.boardInteractive.set(true);
    this.viewState.set('active');
    this.startChapterDrill();
  }

  restartRepertoire() {
    this.clearTimers();
    const study = this.selectedStudy();
    if (study) {
      this.drillProgressService.clearProgress(study.id);
    }
    this.lastMistake.set(null);
    this.hasMadeMove.set(false);
    this.currentChapterIndex.set(0);
    this.boardInteractive.set(true);
    this.startChapterDrill();
    this.viewState.set('active');
  }
}
