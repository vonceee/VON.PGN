import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AddChapterComponent } from './add-chapter.component';
import { Study, StudyChapter } from '../../../models/study.model';

function makeChapters(count: number): StudyChapter[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    study_id: 1,
    name: `Chapter ${idx + 1}`,
    order: idx + 1,
  }));
}

describe('AddChapterComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddChapterComponent],
    }).compileComponents();
  });

  it('starts with a blank chapter name and computes position after active chapter', () => {
    const fixture = TestBed.createComponent(AddChapterComponent);
    const chapters = makeChapters(500);
    const study: Study = { id: 1, name: 'Test Study', chapters };

    fixture.componentRef.setInput('study', study);
    fixture.componentRef.setInput('currentChapter', chapters[52]); // Chapter 53
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.newChapterName()).toBe('');
    expect(comp.targetChapterPosition()).toBe(54);
    expect(comp.isNewChapterFormValid()).toBe(true);
  });

  it('falls back to chapters length + 1 when no active chapter is selected', () => {
    const fixture = TestBed.createComponent(AddChapterComponent);
    const chapters = makeChapters(500);
    const study: Study = { id: 1, name: 'Test Study', chapters };

    fixture.componentRef.setInput('study', study);
    fixture.componentRef.setInput('currentChapter', null);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    expect(fixture.componentInstance.targetChapterPosition()).toBe(501);
  });

  it('auto-fills "Chapter <position>" when submitted with a blank name', () => {
    const fixture = TestBed.createComponent(AddChapterComponent);
    const chapters = makeChapters(10);
    const study: Study = { id: 1, name: 'Test Study', chapters };

    fixture.componentRef.setInput('study', study);
    fixture.componentRef.setInput('currentChapter', chapters[2]); // Chapter 3
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const emitted: any[] = [];
    fixture.componentInstance.chapterCreated.subscribe((val) => emitted.push(val));

    fixture.componentInstance.submitNewChapter();
    expect(emitted).toHaveLength(1);
    expect(emitted[0].name).toBe('Chapter 4');
  });

  it('still requires PGN or FEN content on those respective tabs', () => {
    const fixture = TestBed.createComponent(AddChapterComponent);
    const chapters = makeChapters(3);
    fixture.componentRef.setInput('study', { id: 1, name: 'Test', chapters });
    fixture.componentRef.setInput('currentChapter', chapters[0]);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.newChapterActiveTab.set('pgn');
    expect(comp.isNewChapterFormValid()).toBe(false);
    comp.newChapterPgn.set('1. e4 e5');
    expect(comp.isNewChapterFormValid()).toBe(true);

    comp.newChapterActiveTab.set('fen');
    comp.newChapterFen.set('');
    expect(comp.isNewChapterFormValid()).toBe(false);
  });
});
