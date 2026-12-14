import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DialogRef } from '@angular/cdk/dialog';

@Component({
  selector: 'app-shortcuts-dialog',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="bg-white rounded-4xl max-w-xl max-h-[90vh] flex flex-col relative overflow-hidden">
      <div class="p-6 pb-0 flex items-center shrink-0">
        <h2 class="text-2xl">Keyboard shortcuts</h2>
        <button (click)="dialogRef.close()" class="text-gray-500 cursor-pointer transition-colors" title="Close">
          <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-8">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-2">
          @for (item of otherShortcuts; track item.label) {
            <div class="flex items-center justify-between py-1.5 group">
              <span class="text-sm/6 opacity-80 group-hover:text-slate-900">
                {{ item.label }}
              </span>
              <div class="flex items-center gap-1">
                @for (key of item.keys; track $index) {
                   <kbd class="min-w-[24px] h-6 flex items-center justify-center px-1.5 bg-surface border border-slate-200 rounded text-xs font-semibold text-gray-500">{{ key }}</kbd>
                   @if (!$last) { <span class="text-xs mx-0.5">/</span> }
                }
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class ShortcutsDialogComponent {
  dialogRef = inject(DialogRef);

  otherShortcuts = [
    { label: 'Flip Board', keys: ['F'] },
    { label: 'Open Annotation Dialog', keys: ['A', 'Enter'] },
    { label: 'Next Move', keys: ['→'] },
    { label: 'Previous Move', keys: ['←'] },
    { label: 'Next Chapter', keys: ['Shift + →'] },
    { label: 'Previous Chapter', keys: ['Shift + ←'] },
    { label: 'Start of Game', keys: ['Home'] },
    { label: 'End of Game', keys: ['End'] },
    { label: 'Toggle Engine', keys: ['L'] },
  ];
}
