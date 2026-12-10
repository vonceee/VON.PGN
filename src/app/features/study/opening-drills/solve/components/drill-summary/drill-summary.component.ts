import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { heroArrowPath, heroArrowLeft } from '@ng-icons/heroicons/outline';

/**
 * Summary view presented upon completion of an opening drill run.
 * 
 * WHY: Modularizes post-drill completion readout and restarting/continuation
 *      workflows into an OnPush component.
 */
@Component({
  selector: 'app-drill-summary',
  standalone: true,
  imports: [CommonModule, RouterModule, NgIconComponent],
  templateUrl: './drill-summary.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideIcons({
      heroArrowPath,
      heroArrowLeft,
    }),
  ],
  host: {
    class: 'block lg:my-auto',
  },
})
export class DrillSummaryComponent {
  studyId = input<string | number | undefined>();
  studyName = input<string | undefined>();

  restart = output<void>();
  backToSelection = output<void>();
}
