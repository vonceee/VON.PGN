import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-docs-core-concepts',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <h2 class="text-3xl font-semibold mb-6 border-b border-slate-200 pb-4">
      Core Concepts
    </h2>
    <div class="prose prose-slate max-w-none text-gray-500">
      <p class="text-lg leading-relaxed mb-6">
        Learn about the core features that power the vonchess ecosystem, including collaborative studies and opening
        drills.
      </p>

      <div class="space-y-8 my-8">
        <div id="collaborative-studies" class="border-l-4 border-blue-600 pl-6 py-1">
          <h3 class="text-xl font-semibold text-slate-900 mb-2">Collaborative studies</h3>
          <p class="text-sm leading-relaxed text-gray-500">
            Studies are interactive, multiplayer boards where you can import PGNs, play through variations, and
            analyze with friends in real-time. Simply create a study from the <a routerLink="/study"
              class="text-blue-600 underline">Studies list</a> and share the link.
          </p>
        </div>

        <div id="opening-drills" class="border-l-4 border-blue-600 pl-6 py-1">
          <h3 class="text-xl font-semibold text-slate-900 mb-2">Opening Drills</h3>
          <p class="text-sm leading-relaxed text-gray-500">
            Build muscle memory for your opening repertoire. In the <a routerLink="/study/drills"
              class="text-blue-600 underline">Drills section</a>, you can practice your white and black repertoires.
            The system simulates computer responses based on your loaded moves to test your knowledge.
          </p>
        </div>
      </div>
    </div>
  `
})
export class CoreConceptsComponent { }
