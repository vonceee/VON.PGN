import { Injectable, inject, PLATFORM_ID, DestroyRef } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface StudyShortcutsHandlers {
  flipBoard: () => void;
  toggleEngine?: () => void;
  nextChapter: () => void;
  prevChapter: () => void;
  isEngineVisible?: () => boolean;
  canEdit: () => boolean;
  getCurrentNode: () => any;
  annotateMove: (node: any) => void;
}

/**
 * Global keyboard shortcuts service for the Study view.
 *
 * WHY: Centralizes hotkey bindings across board manipulation, navigation, and annotations.
 * Ensures listener cleanup on injector destruction and prevents unwanted multi-chapter skips
 * caused by OS key repeat or rapid switch bounce.
 */
@Injectable()
export class StudyShortcutsService {
  private platformId = inject(PLATFORM_ID);
  private destroyRef = inject(DestroyRef, { optional: true });
  private handlers: StudyShortcutsHandlers | null = null;
  private isListening = false;
  private lastChapterNavTime = 0;
  private readonly CHAPTER_NAV_COOLDOWN_MS = 200;

  private keydownListener = (event: KeyboardEvent) => this.handleKeyboardEvent(event);

  constructor() {
    this.destroyRef?.onDestroy(() => {
      this.unregister();
    });
  }

  register(handlers: StudyShortcutsHandlers): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.unregister();
    this.handlers = handlers;
    window.addEventListener('keydown', this.keydownListener);
    this.isListening = true;
  }

  unregister(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.isListening) {
      window.removeEventListener('keydown', this.keydownListener);
      this.isListening = false;
    }
    this.handlers = null;
  }

  private handleKeyboardEvent(event: KeyboardEvent): void {
    if (!this.handlers) return;

    // Ignore if typing in any input/textarea/editable
    const target = event.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

    const key = event.key;
    const keyLower = key.toLowerCase();

    // --- 1. Global Study Shortcuts (Available to everyone) ---

    // Flip Board
    if (keyLower === 'f') {
      if (event.repeat) return;
      event.preventDefault();
      this.handlers.flipBoard();
      return;
    }

    // Toggle Engine
    if (keyLower === 'l' && this.handlers.isEngineVisible && this.handlers.isEngineVisible()) {
      if (event.repeat) return;
      event.preventDefault();
      this.handlers.toggleEngine?.();
      return;
    }

    // Next / Previous Chapter (guarded against OS repeat & rapid bounce)
    if (event.shiftKey && (key === 'ArrowRight' || key === 'ArrowLeft')) {
      if (event.repeat) return;
      event.preventDefault();

      const now = performance.now();
      if (now - this.lastChapterNavTime < this.CHAPTER_NAV_COOLDOWN_MS) {
        return;
      }
      this.lastChapterNavTime = now;

      if (key === 'ArrowRight') {
        this.handlers.nextChapter();
      } else {
        this.handlers.prevChapter();
      }
      return;
    }

    // --- 2. Editor Shortcuts (Require canEdit permissions) ---
    if (!this.handlers.canEdit()) return;

    const node = this.handlers.getCurrentNode();
    if (!node) return;

    // Handle Annotation opening (A, Ctrl+A, or Enter)
    if (
      (keyLower === 'a' && !event.altKey && !event.shiftKey) ||
      (key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.altKey)
    ) {
      if (event.repeat) return;
      event.preventDefault();
      this.handlers.annotateMove(node);
      return;
    }
  }
}
