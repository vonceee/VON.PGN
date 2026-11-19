import { Component, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DialogRef } from '@angular/cdk/dialog';
import { TextInputComponent, SelectComponent, SelectItem } from '@shared/ui';
import { BottomSheetDirective } from '@shared/directives';
import { TacticsService } from '../../../services/tactics.service';
import { PUZZLE_THEMES_HIERARCHY } from '../../../themes/puzzle-themes.config';

@Component({
  selector: 'app-create-woodpecker-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TextInputComponent,
    SelectComponent,
    BottomSheetDirective,
  ],
  templateUrl: './create-woodpecker-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateWoodpeckerDialogComponent {
  dialogRef = inject(DialogRef<boolean>);
  private tacticsService = inject(TacticsService);
  private router = inject(Router);

  name = signal('My Woodpecker Training');
  totalPuzzles = signal<number>(100);
  theme = signal<string>('mix');
  ratingPreset = signal<number>(0);

  isSubmitting = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  readonly puzzleSizeOptions: SelectItem<number>[] = [
    { label: '10 Puzzles', value: 10 },
    { label: '25 Puzzles', value: 25 },
    { label: '50 Puzzles', value: 50 },
    { label: '100 Puzzles', value: 100 },
  ];

  readonly ratingPresetOptions: SelectItem<number>[] = [
    { label: 'Beginner (1200 - 1600)', value: 0 },
    { label: 'Intermediate (1600 - 2000)', value: 1 },
    { label: 'Advanced (2000 - 2400)', value: 2 },
    { label: 'Master (2400+)', value: 3 },
  ];

  private readonly ratingRanges = [
    { min: 1200, max: 1600 },
    { min: 1600, max: 2000 },
    { min: 2000, max: 2400 },
    { min: 2400, max: 4000 },
  ];

  readonly themeOptions = computed<SelectItem<string>[]>(() => {
    const items: SelectItem<string>[] = [];
    const filteredHierarchy = PUZZLE_THEMES_HIERARCHY.filter(
      category => !['Origin', 'Lengths', 'Goals', 'Special Moves'].includes(category.name)
    );

    for (const category of filteredHierarchy) {
      if (category.name !== 'Recommended') {
        items.push({
          label: category.name.toUpperCase(),
          isHeader: true,
        });
      }

      for (const t of category.themes) {
        items.push({
          label: t.name,
          value: t.key,
        });
      }
    }

    return items;
  });

  onSubmit() {
    const sessionName = this.name().trim();
    if (!sessionName || this.isSubmitting()) {
      return;
    }

    const selectedPreset = this.ratingPreset();
    const range = this.ratingRanges[selectedPreset] ?? this.ratingRanges[0];

    const config = {
      name: sessionName,
      total_puzzles: Number(this.totalPuzzles()),
      theme: this.theme() || 'mix',
      rating_min: range.min,
      rating_max: range.max,
    };

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.tacticsService.createWoodpeckerSession(config).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.dialogRef.close(true);
        this.router.navigate(['/tactics/woodpecker/solve', res.session.id]);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err.error?.error || 'Failed to create training session. Please try again.');
      },
    });
  }
}
