import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { TextInputComponent } from '@shared/ui';
import { BottomSheetDirective } from '@shared/directives';

export interface AddChapterDialogData {
  nextChapterIndex: number;
}

export interface AddChapterDialogResult {
  name: string;
  pgn?: string;
}

@Component({
  selector: 'app-add-chapter-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, TextInputComponent, BottomSheetDirective],
  templateUrl: './add-chapter-dialog.component.html',
})
export class AddChapterDialogComponent {
  dialogRef = inject(DialogRef<AddChapterDialogResult>);
  data = inject<AddChapterDialogData>(DIALOG_DATA, { optional: true });

  name = signal(`Chapter ${this.data?.nextChapterIndex ?? 1}`);
  pgn = signal('');
  isReadingFile = signal(false);
  fileName = signal('');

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

      if (!this.name().trim() || this.name().startsWith('Chapter ')) {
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
    if (!enteredName && !this.pgn().trim()) return;

    this.dialogRef.close({
      name: enteredName || `Chapter ${this.data?.nextChapterIndex ?? 1}`,
      pgn: this.pgn().trim() || undefined,
    });
  }
}

