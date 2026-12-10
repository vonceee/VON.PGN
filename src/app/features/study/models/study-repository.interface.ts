import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { Study } from './study.model';

export interface StudyRepository {
  getStudies(
    my?: boolean,
    category?: string,
    forceRefresh?: boolean,
    search?: string,
    sort?: string,
    include?: string
  ): Observable<any>;

  getStudyRaw(id: number | string): Observable<{ data: Study }>;

  createStudy(
    name: string,
    description?: string,
    visibility?: string,
    category?: string,
    orientation?: string,
    pgn?: string
  ): Observable<any>;

  updateStudy(id: number | string, data: any): Observable<any>;

  deleteStudy(id: number | string): Observable<any>;

  addChapter(
    studyId: number | string,
    name: string,
    fen?: string,
    orientation?: 'white' | 'black',
    pgn?: string,
    afterChapterId?: number
  ): Observable<any>;

  updateChapter(
    studyId: number | string,
    chapterId: number,
    data: any,
    silent?: boolean
  ): Observable<any>;

  deleteChapter(studyId: number | string, chapterId: number): Observable<any>;

  deleteChapters(studyId: number | string, chapterIds: number[]): Observable<any>;

  reorderChapters(studyId: number | string, chapterIds: number[]): Observable<any>;

  importPgn(studyId: number | string, pgn: string, afterChapterId?: number): Observable<any>;

  clearCache?(): void;
}

export const STUDY_REPOSITORY = new InjectionToken<StudyRepository>('STUDY_REPOSITORY');

