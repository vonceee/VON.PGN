import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, from, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Study, StudyChapter, MoveNode } from '../../features/study/models/study.model';
import { StudyRepository } from '../../features/study/models/study-repository.interface';
import { parsePgnGames } from '../utils/chess-tree.utils';

const LEGACY_STORAGE_KEY = 'von_offline_studies_db_v1';
const DB_NAME = 'von_chess_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'studies';
const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

@Injectable({
  providedIn: 'root',
})
export class OfflineStudyService implements StudyRepository {
  private platformId = inject(PLATFORM_ID);
  private dbPromise: Promise<IDBDatabase> | null = null;

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private getDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (!this.isBrowser || typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not available in current environment'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        this.migrateLegacyLocalStorage(db);
        resolve(db);
      };

      request.onerror = () => {
        console.error('[OfflineStudyService] Failed to open IndexedDB:', request.error);
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  private migrateLegacyLocalStorage(db: IDBDatabase): void {
    if (!this.isBrowser) return;
    try {
      const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return;
      const studies: Study[] = JSON.parse(raw);
      if (Array.isArray(studies) && studies.length > 0) {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const s of studies) {
          store.put(s);
        }
        tx.oncomplete = () => {
          try {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
            console.log('[OfflineStudyService] Migrated legacy studies into IndexedDB');
          } catch (e) {}
        };
      }
    } catch (e) {
      console.warn('[OfflineStudyService] Migration warning:', e);
    }
  }

  getStudies(
    my?: boolean,
    category?: string,
    forceRefresh?: boolean,
    search?: string,
    sort?: string,
    include?: string
  ): Observable<{ data: Study[] }> {
    return from(
      this.getDb().then(
        (db) =>
          new Promise<{ data: Study[] }>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const req = store.getAll();
            req.onsuccess = () => {
              const allStudies = (req.result || []) as Study[];
              allStudies.sort((a, b) => {
                const ta = new Date(a.updated_at || 0).getTime();
                const tb = new Date(b.updated_at || 0).getTime();
                return tb - ta;
              });
              resolve({ data: allStudies });
            };
            req.onerror = () => reject(req.error);
          })
      )
    ).pipe(
      catchError((err) => {
        console.error('[OfflineStudyService] getStudies error:', err);
        return of({ data: [] });
      })
    );
  }

  getStudyRaw(id: string | number): Observable<{ data: Study }> {
    return from(
      this.getDb().then(
        (db) =>
          new Promise<{ data: Study }>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);

            const numId = Number(id);
            const keyToSearch = !isNaN(numId) ? numId : id;
            const req = store.get(keyToSearch);

            req.onsuccess = () => {
              const study = req.result as Study | undefined;
              if (study) {
                resolve({ data: study });
                return;
              }

              // Fallback: search all in case ID type differs (string vs number)
              const allReq = store.getAll();
              allReq.onsuccess = () => {
                const found = (allReq.result as Study[]).find(
                  (s) => String(s.id) === String(id)
                );
                if (found) {
                  resolve({ data: found });
                } else {
                  reject({ status: 404, message: 'Study not found' });
                }
              };
              allReq.onerror = () =>
                reject({ status: 404, message: 'Study not found' });
            };
            req.onerror = () =>
              reject({ status: 404, message: 'Study not found' });
          })
      )
    );
  }

  createStudy(
    name: string,
    description: string = '',
    visibility: string = 'public',
    category: string = 'opening_repertoire',
    orientation: string = 'white',
    pgn?: string
  ): Observable<{ data: Study }> {
    return from(
      this.getDb().then(async (db) => {
        const now = new Date().toISOString();
        const studyId = Date.now();
        let chapters: StudyChapter[] = [];

        if (pgn && pgn.trim()) {
          const parsedGames = parsePgnGames(pgn);
          if (parsedGames.length > 0) {
            chapters = parsedGames.map((game, idx) => ({
              id: studyId + idx + 1,
              study_id: studyId,
              name: game.name || `Game ${idx + 1}`,
              initial_fen: game.initialFen,
              current_fen: game.initialFen,
              orientation: game.orientation,
              moves: game.nodes && game.nodes.length > 0 ? (game.nodes as any) : (game.rawPgn ? { pgn: game.rawPgn } : game.moves),
              move_tree: game.nodes,
              shapes: [],
              order: idx,
              pgn_tags: this.filterImportedTags(game.headers),
              created_at: now,
              updated_at: now,
            }));

            if (
              !name &&
              parsedGames[0].headers['Event'] &&
              parsedGames[0].headers['Event'] !== '?' &&
              !parsedGames[0].headers['Event'].toLowerCase().includes('untitled')
            ) {
              name = parsedGames[0].headers['Event'];
            }
          }
        }

        if (chapters.length === 0) {
          chapters = [
            {
              id: studyId + 1,
              study_id: studyId,
              name: 'Game 1',
              initial_fen: STARTING_FEN,
              current_fen: STARTING_FEN,
              orientation: orientation === 'black' ? 'black' : 'white',
              moves: [],
              move_tree: [],
              shapes: [],
              order: 0,
              created_at: now,
              updated_at: now,
            },
          ];
        }

        const newStudy: Study = {
          id: studyId,
          name: name || 'Untitled Study',
          description,
          visibility: visibility as any,
          engine_visibility: 'everyone',
          export_visibility: 'everyone',
          category: category as any,
          orientation: orientation as any,
          user_id: 1,
          owner: { id: 1, name: 'Offline Player' },
          collaborators: [],
          chapters_count: chapters.length,
          chapters,
          preview_fen: chapters[0].initial_fen || STARTING_FEN,
          created_at: now,
          updated_at: now,
        };

        return new Promise<{ data: Study }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const putReq = store.put(newStudy);

          putReq.onsuccess = () => resolve({ data: newStudy });
          putReq.onerror = () => {
            console.error('[OfflineStudyService] Failed to save study to IndexedDB', putReq.error);
            reject(putReq.error);
          };
        });
      })
    );
  }

  updateStudy(id: string | number, data: Partial<Study>): Observable<{ data: Study }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ data: Study }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(id);
          const getReq = !isNaN(numId) ? store.get(numId) : store.get(id);

          getReq.onsuccess = () => {
            const study = getReq.result as Study | undefined;
            if (!study) {
              const allReq = store.getAll();
              allReq.onsuccess = () => {
                const found = (allReq.result as Study[]).find(
                  (s) => String(s.id) === String(id)
                );
                if (!found) {
                  reject({ status: 404, message: 'Study not found' });
                  return;
                }
                saveUpdated(found);
              };
              allReq.onerror = () => reject({ status: 404, message: 'Study not found' });
            } else {
              saveUpdated(study);
            }

            function saveUpdated(target: Study) {
              const updated: Study = {
                ...target,
                ...data,
                updated_at: new Date().toISOString(),
              };
              const putReq = store.put(updated);
              putReq.onsuccess = () => resolve({ data: updated });
              putReq.onerror = () => reject(putReq.error);
            }
          };
          getReq.onerror = () => reject(getReq.error);
        });
      })
    );
  }

  deleteStudy(id: string | number): Observable<{ success: boolean }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ success: boolean }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(id);
          const delReq = !isNaN(numId) ? store.delete(numId) : store.delete(id);
          delReq.onsuccess = () => resolve({ success: true });
          delReq.onerror = () => reject(delReq.error);
        });
      })
    );
  }

  private insertChaptersAtAnchor(
    existing: StudyChapter[],
    incoming: StudyChapter[],
    afterChapterId?: number
  ): { merged: StudyChapter[]; insertIndex: number } {
    const anchorIndex =
      afterChapterId !== undefined && afterChapterId !== null
        ? existing.findIndex((c) => String(c.id) === String(afterChapterId))
        : -1;
    const insertIndex = anchorIndex !== -1 ? anchorIndex + 1 : existing.length;
    const merged = [
      ...existing.slice(0, insertIndex),
      ...incoming,
      ...existing.slice(insertIndex),
    ].map((chap, idx) => ({ ...chap, order: idx }));
    return { merged, insertIndex };
  }

  addChapter(
    studyId: string | number,
    name: string,
    fen?: string,
    orientation?: 'white' | 'black',
    pgn?: string,
    afterChapterId?: number
  ): Observable<{ data: StudyChapter }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ data: StudyChapter }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(studyId);
          const getReq = !isNaN(numId) ? store.get(numId) : store.get(studyId);

          getReq.onsuccess = () => {
            const study = getReq.result as Study | undefined;
            if (!study) {
              reject({ status: 404, message: 'Study not found' });
              return;
            }

            const chapters = study.chapters || [];
            const now = new Date().toISOString();

            let initialFen = fen && fen.trim() ? fen.trim() : STARTING_FEN;
            let moves: string[] = [];
            let moveTree: MoveNode[] = [];
            let pgnTags: Record<string, string> | undefined;
            let finalOrientation: 'white' | 'black' = orientation || study.orientation || 'white';

            if (pgn && pgn.trim()) {
              const parsed = parsePgnGames(pgn);
              if (parsed.length > 0) {
                const first = parsed[0];
                initialFen = first.initialFen;
                moves = first.moves;
                moveTree = first.nodes;
                pgnTags = this.filterImportedTags(first.headers);
                finalOrientation = first.orientation;
                if (!name && first.name) {
                  name = first.name;
                }
              }
            }

            const anchorIndex =
              afterChapterId !== undefined && afterChapterId !== null
                ? chapters.findIndex((c) => String(c.id) === String(afterChapterId))
                : -1;
            const insertIndex = anchorIndex !== -1 ? anchorIndex + 1 : chapters.length;

            const newChapter: StudyChapter = {
              id: Date.now(),
              study_id: study.id,
              name: name.trim() || `Chapter ${insertIndex + 1}`,
              initial_fen: initialFen,
              current_fen: initialFen,
              orientation: finalOrientation,
              moves,
              move_tree: moveTree,
              shapes: [],
              order: insertIndex,
              pgn_tags: pgnTags,
              created_at: now,
              updated_at: now,
            };

            const { merged } = this.insertChaptersAtAnchor(chapters, [newChapter], afterChapterId);
            study.chapters = merged;
            study.chapters_count = merged.length;
            study.updated_at = now;

            const putReq = store.put(study);
            putReq.onsuccess = () => resolve({ data: merged[insertIndex] });
            putReq.onerror = () => reject(putReq.error);
          };
          getReq.onerror = () => reject(getReq.error);
        });
      })
    );
  }

  importPgn(
    studyId: string | number,
    pgn: string,
    afterChapterId?: number
  ): Observable<{ success: boolean; data: { chapters: StudyChapter[] } }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ success: boolean; data: { chapters: StudyChapter[] } }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(studyId);
          const getReq = !isNaN(numId) ? store.get(numId) : store.get(studyId);

          getReq.onsuccess = () => {
            const study = getReq.result as Study | undefined;
            if (!study) {
              reject({ status: 404, message: 'Study not found' });
              return;
            }

            const now = new Date().toISOString();
            const existingChapters = study.chapters || [];
            const anchorIndex =
              afterChapterId !== undefined && afterChapterId !== null
                ? existingChapters.findIndex((c) => String(c.id) === String(afterChapterId))
                : -1;
            const insertIndex = anchorIndex !== -1 ? anchorIndex + 1 : existingChapters.length;
            const parsedGames = parsePgnGames(pgn);
            const newChapters: StudyChapter[] = [];

            parsedGames.forEach((game, idx) => {
              const chapId = Date.now() + idx + Math.floor(Math.random() * 1000);
              newChapters.push({
                id: chapId,
                study_id: study.id,
                name: game.name || `Chapter ${insertIndex + idx + 1}`,
                initial_fen: game.initialFen,
                current_fen: game.initialFen,
                orientation: game.orientation,
                moves: game.nodes && game.nodes.length > 0 ? (game.nodes as any) : (game.rawPgn ? { pgn: game.rawPgn } : game.moves),
                move_tree: game.nodes,
                shapes: [],
                order: insertIndex + idx,
                pgn_tags: this.filterImportedTags(game.headers),
                created_at: now,
                updated_at: now,
              });
            });

            const { merged } = this.insertChaptersAtAnchor(existingChapters, newChapters, afterChapterId);
            study.chapters = merged;
            study.chapters_count = merged.length;
            study.updated_at = now;

            const putReq = store.put(study);
            putReq.onsuccess = () => resolve({ success: true, data: { chapters: newChapters } });
            putReq.onerror = () => reject(putReq.error);
          };
          getReq.onerror = () => reject(getReq.error);
        });
      })
    );
  }

  updateChapter(
    studyId: string | number,
    chapterId: number,
    data: Partial<StudyChapter>,
    silent?: boolean
  ): Observable<{ data: StudyChapter }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ data: StudyChapter }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(studyId);
          const getReq = !isNaN(numId) ? store.get(numId) : store.get(studyId);

          getReq.onsuccess = () => {
            const study = getReq.result as Study | undefined;
            if (!study) {
              reject({ status: 404, message: 'Study not found' });
              return;
            }

            const chapters = study.chapters || [];
            const idx = chapters.findIndex((c) => String(c.id) === String(chapterId));
            if (idx === -1) {
              reject({ status: 404, message: 'Chapter not found' });
              return;
            }

            const now = new Date().toISOString();
            const updatedChapter: StudyChapter = {
              ...chapters[idx],
              ...data,
              updated_at: now,
            };

            chapters[idx] = updatedChapter;
            study.chapters = chapters;
            study.updated_at = now;

            const putReq = store.put(study);
            putReq.onsuccess = () => resolve({ data: updatedChapter });
            putReq.onerror = () => reject(putReq.error);
          };
          getReq.onerror = () => reject(getReq.error);
        });
      })
    );
  }

  deleteChapter(studyId: string | number, chapterId: number): Observable<{ success: boolean }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ success: boolean }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(studyId);
          const getReq = !isNaN(numId) ? store.get(numId) : store.get(studyId);

          getReq.onsuccess = () => {
            const study = getReq.result as Study | undefined;
            if (!study) {
              reject({ status: 404, message: 'Study not found' });
              return;
            }

            study.chapters = (study.chapters || []).filter(
              (c) => String(c.id) !== String(chapterId)
            );
            study.chapters_count = study.chapters.length;
            study.updated_at = new Date().toISOString();

            const putReq = store.put(study);
            putReq.onsuccess = () => resolve({ success: true });
            putReq.onerror = () => reject(putReq.error);
          };
          getReq.onerror = () => reject(getReq.error);
        });
      })
    );
  }

  deleteChapters(studyId: string | number, chapterIds: number[]): Observable<{ success: boolean }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ success: boolean }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(studyId);
          const getReq = !isNaN(numId) ? store.get(numId) : store.get(studyId);

          getReq.onsuccess = () => {
            const study = getReq.result as Study | undefined;
            if (!study) {
              reject({ status: 404, message: 'Study not found' });
              return;
            }

            const idSet = new Set(chapterIds.map((id) => String(id)));
            const remaining = (study.chapters || []).filter((c) => !idSet.has(String(c.id)));
            if (remaining.length === 0) {
              reject({ status: 422, message: 'At least one chapter must remain in the study.' });
              return;
            }

            study.chapters = remaining;
            study.chapters_count = remaining.length;
            study.updated_at = new Date().toISOString();

            const putReq = store.put(study);
            putReq.onsuccess = () => resolve({ success: true });
            putReq.onerror = () => reject(putReq.error);
          };
          getReq.onerror = () => reject(getReq.error);
        });
      })
    );
  }

  reorderChapters(studyId: string | number, chapterIds: number[]): Observable<{ success: boolean }> {
    return from(
      this.getDb().then((db) => {
        return new Promise<{ success: boolean }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const numId = Number(studyId);
          const getReq = !isNaN(numId) ? store.get(numId) : store.get(studyId);

          getReq.onsuccess = () => {
            const study = getReq.result as Study | undefined;
            if (!study || !study.chapters) {
              resolve({ success: true });
              return;
            }

            const chapterMap = new Map(study.chapters.map((c) => [c.id, c]));
            const reordered: StudyChapter[] = [];
            chapterIds.forEach((id, index) => {
              const ch = chapterMap.get(id);
              if (ch) {
                reordered.push({ ...ch, order: index });
              }
            });

            study.chapters = reordered;
            study.updated_at = new Date().toISOString();

            const putReq = store.put(study);
            putReq.onsuccess = () => resolve({ success: true });
            putReq.onerror = () => reject(putReq.error);
          };
          getReq.onerror = () => reject(getReq.error);
        });
      })
    );
  }

  clearCache(): void {
    // No-op for IndexedDB
  }

  /**
   * Keeps only player names and ratings from imported PGN headers.
   */
  private filterImportedTags(headers?: Record<string, string>): Record<string, string> {
    if (!headers) return {};
    const allowed = ['White', 'Black', 'WhiteElo', 'BlackElo'];
    const filtered: Record<string, string> = {};
    for (const key of allowed) {
      if (headers[key]) {
        filtered[key] = headers[key];
      }
    }
    return filtered;
  }
}
