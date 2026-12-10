import { MoveNode } from '../../../models/study.model';

/**
 * Represents a single compiled move variation sequence in a repertoire chapter.
 */
export interface MovePath {
  id: string;
  moves: MoveNode[];
}

/**
 * Real-time feedback alert data for a mistake made during active drilling.
 */
export interface MistakeAlert {
  played: string;
  correct: string;
  studyId: number | string;
  chapterId: number;
  chapterName: string;
}

/**
 * Lifecycle status of a locally saved opening drill session.
 */
export type OpeningDrillProgressStatus = 'in_progress' | 'completed';

/**
 * Persisted chapter-level checkpoint for an opening repertoire drill.
 */
export interface OpeningDrillProgress {
  studyId: string;
  chapterId: number;
  chapterIndex: number;
  chapterName: string;
  totalChapters: number;
  status: OpeningDrillProgressStatus;
  updatedAt: number;
}
