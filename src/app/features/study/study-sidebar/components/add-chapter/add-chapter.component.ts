import { Component, input, output, signal, computed, model } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Study, StudyChapter } from '../../../models/study.model';
import { SelectComponent, SelectItem, TextInputComponent } from '@shared/ui';

export type ChapterTab = 'empty' | 'editor' | 'fen' | 'pgn';

@Component({
  selector: 'app-study-add-chapter',
  standalone: true,
  imports: [CommonModule, FormsModule, SelectComponent, TextInputComponent],
  templateUrl: './add-chapter.component.html'
})
export class AddChapterComponent {

  study = input.required<Study | null>();
  currentChapter = input<StudyChapter | null>(null);
  canEdit = input.required<boolean>();

  newChapterActiveTab = model<ChapterTab>('empty');
  newChapterOrientation = model<'white' | 'black'>('white');
  newChapterFen = model<string>('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  chapterCreated = output<{ name: string; type: ChapterTab; fen: string; pgn: string; orientation: 'white' | 'black' }>();

  newChapterName = signal('');
  newChapterPgn = signal('');
  isReadingFiles = signal(false);
  fileSummary = signal('');

  readonly orientationOptions: SelectItem<'white' | 'black'>[] = [
    { label: 'White', value: 'white' },
    { label: 'Black', value: 'black' },
  ];

  readonly chapterTabOptions: SelectItem<ChapterTab>[] = [
    { label: 'Empty board', value: 'empty' },
    { label: 'Board editor', value: 'editor' },
    { label: 'FEN input', value: 'fen' },
    { label: 'PGN file/text', value: 'pgn' },
  ];

  addChapterTabs: { id: ChapterTab; label: string }[] = [
    { id: 'empty', label: 'Empty board' },
    { id: 'editor', label: 'Board editor' },
    { id: 'fen', label: 'FEN input' },
    { id: 'pgn', label: 'PGN file/text' },
  ];

  targetChapterPosition = computed(() => {
    const chapters = this.study()?.chapters || [];
    const current = this.currentChapter();
    if (current) {
      const idx = chapters.findIndex(c => String(c.id) === String(current.id));
      if (idx !== -1) return idx + 2;
    }
    return chapters.length + 1;
  });

  onTabChange(tab: ChapterTab) {
    this.newChapterActiveTab.set(tab);
  }

  onOrientationChange(orientation: 'white' | 'black') {
    this.newChapterOrientation.set(orientation);
  }

  isNewChapterFormValid(): boolean {
    if (this.newChapterActiveTab() === 'pgn' && !this.newChapterPgn().trim()) return false;
    if (this.newChapterActiveTab() === 'fen' && !this.newChapterFen().trim()) return false;
    return true;
  }

  onNewChapterFilesSelected(event: any) {
    const files = event.target.files as FileList;
    if (!files || files.length === 0) return;

    this.isReadingFiles.set(true);
    const readers: Promise<string>[] = [];

    Array.from(files).forEach(file => {
      readers.push(new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.readAsText(file);
      }));
    });

    Promise.all(readers).then(contents => {
      const combinedPgn = contents.join('\n\n');
      this.newChapterPgn.update(current => current ? current + '\n\n' + combinedPgn : combinedPgn);
      this.fileSummary.set(`Successfully loaded ${files.length} file(s)`);
      this.isReadingFiles.set(false);
      event.target.value = '';
    }).catch(err => {
      console.error('Error reading files:', err);
      this.isReadingFiles.set(false);
    });
  }

  submitNewChapter() {
    if (!this.isNewChapterFormValid()) return;

    const resolvedName = this.newChapterName().trim() || `Chapter ${this.targetChapterPosition()}`;

    this.chapterCreated.emit({
      name: resolvedName,
      type: this.newChapterActiveTab(),
      orientation: this.newChapterOrientation(),
      fen: this.newChapterFen(),
      pgn: this.newChapterPgn()
    });
  }
}
