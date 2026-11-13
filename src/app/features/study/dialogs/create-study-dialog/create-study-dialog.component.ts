import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogRef } from '@angular/cdk/dialog';
import { TextInputComponent, SelectComponent, SelectItem } from '@shared/ui';
import { BottomSheetDirective } from '@shared/directives';
import { environment } from '../../../../../environments/environment';

export interface CreateStudyDialogResult {
  name: string;
  pgn?: string;
  visibility?: 'public' | 'private' | 'unlisted';
  category?: 'general' | 'opening_repertoire' | 'middlegame' | 'endgame' | 'lecture';
  orientation?: 'white' | 'black';
}

@Component({
  selector: 'app-create-study-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, TextInputComponent, SelectComponent, BottomSheetDirective],
  templateUrl: './create-study-dialog.component.html',
})
export class CreateStudyDialogComponent {
  dialogRef = inject(DialogRef<CreateStudyDialogResult>);
  isOfflineMode = (environment as any).offlineMode;

  name = signal('');
  visibility = signal<'public' | 'private' | 'unlisted'>((environment as any).offlineMode ? 'private' : 'public');
  category = signal<'general' | 'opening_repertoire' | 'middlegame' | 'endgame' | 'lecture'>('general');
  orientation = signal<'white' | 'black'>('white');

  pgn = signal('');
  isReadingFile = signal(false);
  fileName = signal('');

  readonly visibilityOptions: SelectItem<'public' | 'private' | 'unlisted'>[] = [
    { label: 'Public (Everyone can see)', value: 'public' },
    { label: 'Unlisted (Hidden from search)', value: 'unlisted' },
    { label: 'Private (Only me)', value: 'private' },
  ];

  readonly categoryOptions: SelectItem<'general' | 'opening_repertoire' | 'middlegame' | 'endgame' | 'lecture'>[] = [
    { label: 'General study', value: 'general' },
    { label: 'Opening repertoire', value: 'opening_repertoire' },
    { label: 'Middlegame', value: 'middlegame' },
    { label: 'Endgame', value: 'endgame' },
    { label: 'Lecture', value: 'lecture' },
  ];

  readonly orientationOptions: SelectItem<'white' | 'black'>[] = [
    { label: 'White repertoire', value: 'white' },
    { label: 'Black repertoire', value: 'black' },
  ];

  onFileSelected(event: any) {
    const files = event.target.files as FileList;
    if (!files || files.length === 0) return;

    const file = files[0];
    this.isReadingFile.set(true);
    this.fileName.set(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      this.pgn.set(content);
      this.isReadingFile.set(false);

      if (!this.name().trim()) {
        const cleanName = file.name.replace(/\.pgn$/i, '').replace(/[-_]/g, ' ');
        this.name.set(cleanName);
      }
    };
    reader.onerror = () => {
      this.isReadingFile.set(false);
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  onSubmit() {
    const enteredName = this.name().trim();
    const enteredPgn = this.pgn().trim();

    if (!enteredName && !enteredPgn) return;

    this.dialogRef.close({
      name: enteredName || 'Imported Study',
      pgn: enteredPgn || undefined,
      visibility: this.visibility(),
      category: this.category(),
      orientation: this.category() === 'opening_repertoire' ? this.orientation() : 'white',
    });
  }
}
