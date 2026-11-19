import { Component, OnInit, inject, signal, computed, PLATFORM_ID, ElementRef, ViewChild } from '@angular/core';
import { toSignal, toObservable } from '@angular/core/rxjs-interop';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { StudyService } from '../services/study.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Dialog, DialogModule } from '@angular/cdk/dialog';
import { CreateStudyDialogComponent } from '../dialogs/create-study-dialog/create-study-dialog.component';
import { ConfirmDeleteDialogComponent } from '../dialogs/confirm-delete-dialog/confirm-delete-dialog.component';
import { FormsModule } from '@angular/forms';
import { effect } from '@angular/core';
import { debounceTime, switchMap, catchError, tap } from 'rxjs/operators';
import { of } from 'rxjs';
import { ChessBoardComponent } from '@shared/chess';
import { Study } from '../models/study.model';
import type { Key } from 'chessground/types';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import {
  heroBookOpen,
  heroPuzzlePiece,
  heroTrophy,
  heroAcademicCap,
  heroPlay,
  heroPlus,
} from '@ng-icons/heroicons/outline';


import { FloatingCursorContainerDirective, FloatingCursorTriggerDirective } from '@shared/directives';
import { FloatingCursorComponent, SelectComponent, SelectItem, TextInputComponent } from '@shared/ui';

import { CapabilitiesService } from '../../../core/services/capabilities.service';

@Component({
  selector: 'app-study-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    DialogModule,
    ChessBoardComponent,
    FloatingCursorContainerDirective,
    FloatingCursorTriggerDirective,
    FloatingCursorComponent,
    SelectComponent,
    TextInputComponent,
  ],
  templateUrl: './study-list.component.html',
  providers: [
    provideIcons({
      heroBookOpen,
      heroPuzzlePiece,
      heroTrophy,
      heroAcademicCap,
      heroPlay,
      heroPlus,
    })
  ]
})
export class StudyListComponent implements OnInit {
  private platformId = inject(PLATFORM_ID);
  private studyService = inject(StudyService);
  private toastService = inject(ToastService);
  public authService = inject(AuthService);
  private router = inject(Router);
  private dialog = inject(Dialog);
  private route = inject(ActivatedRoute);
  @ViewChild('pgnFileInput') pgnFileInput?: ElementRef<HTMLInputElement>;

  getCategoryIcon(category?: string): string {
    switch (category) {
      case 'opening_repertoire': return 'heroBookOpen';
      case 'middlegame': return 'heroPuzzlePiece';
      case 'endgame': return 'heroTrophy';
      case 'lecture': return 'heroAcademicCap';
      default: return 'heroAcademicCap';
    }
  }

  getCategoryLabel(category?: string): string {
    switch (category) {
      case 'opening_repertoire': return 'Opening';
      case 'middlegame': return 'Middlegame';
      case 'endgame': return 'Endgame';
      case 'lecture': return 'Lecture';
      default: return 'Study';
    }
  }



  public capabilities = inject(CapabilitiesService);
  public isOfflineMode = this.capabilities.isOfflineMode();
  activeTab = signal<'all' | 'my'>(this.capabilities.isOfflineMode() ? 'my' : 'all');
  isLoggedIn = signal(false);
  isLoading = signal(false);
  searchQuery = signal('');
  sortBy = signal<'last_updated' | 'alphabetical'>('last_updated');
  categoryFilter = signal<'all' | 'general' | 'opening_repertoire' | 'middlegame' | 'endgame' | 'lecture'>('all');

  readonly categoryOptions: SelectItem<'all' | 'general' | 'opening_repertoire' | 'middlegame' | 'endgame' | 'lecture'>[] = [
    { label: 'All categories', value: 'all' },
    { label: 'General study', value: 'general' },
    { label: 'Opening repertoire', value: 'opening_repertoire' },
    { label: 'Middlegame', value: 'middlegame' },
    { label: 'Endgame', value: 'endgame' },
    { label: 'Lecture', value: 'lecture' },
  ];


  refreshTrigger = signal(0);

  queryParams = computed(() => ({
    isMyStudies: this.activeTab() === 'my',
    search: this.searchQuery(),
    sort: this.sortBy(),
    category: this.categoryFilter(),
    refresh: this.refreshTrigger(),
  }));

  private studiesResult = toSignal(
    toObservable(this.queryParams).pipe(
      debounceTime(300),
      tap(() => this.isLoading.set(true)),
      switchMap(params => {
        if (!isPlatformBrowser(this.platformId)) {
          return of({ data: [] });
        }
        const forceRefresh = !!(params.search || params.sort !== 'last_updated' || params.category !== 'all' || params.refresh > 0);
        const categoryVal = params.category === 'all' ? undefined : params.category;
        return this.studyService.getStudies(
          params.isMyStudies,
          categoryVal,
          forceRefresh,
          params.search,
          params.sort
        ).pipe(
          catchError(() => of({ data: [] }))
        );
      }),
      tap(() => this.isLoading.set(false))
    )
  );

  studies = computed(() => this.studiesResult()?.data || []);

  constructor() {
    effect(() => {
      this.isLoggedIn.set(!!this.authService.currentUser());
      if (!this.isLoggedIn() && this.activeTab() === 'my' && !this.isOfflineMode) {
        this.activeTab.set('all');
      }
    });
  }

  ngOnInit() {
    this.route.queryParams.subscribe(params => {
      const category = params['category'];
      if (category === 'opening_repertoire' || category === 'general' || category === 'middlegame' || category === 'endgame' || category === 'lecture') {
        this.categoryFilter.set(category);
      }
      const tab = params['tab'];
      if ((tab === 'all' || tab === 'my') && (!this.isOfflineMode || tab === 'my')) {
        this.activeTab.set(tab);
      }
    });
  }

  setTab(tab: 'all' | 'my') {
    this.activeTab.set(tab);
  }

  onSearchInput(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.searchQuery.set(value);
  }


  onCategoryFilterChange(event: Event) {
    const value = (event.target as HTMLSelectElement).value as 'all' | 'general' | 'opening_repertoire' | 'middlegame' | 'endgame';
    this.categoryFilter.set(value);
  }

  clearSearch() {
    this.searchQuery.set('');
  }

  onAddClick() {
    if (this.isOfflineMode) {
      this.pgnFileInput?.nativeElement.click();
    } else {
      this.createNewStudy();
    }
  }

  onPgnFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];
    const fileName = file.name.replace(/\.[^/.]+$/, '');
    this.isLoading.set(true);

    const reader = new FileReader();
    reader.onload = (e) => {
      const pgnContent = e.target?.result as string;
      this.studyService.createStudy(
        fileName || 'Imported PGN',
        '',
        'private',
        'general',
        'white',
        pgnContent
      ).subscribe({
        next: (res) => {
          this.isLoading.set(false);
          this.toastService.show('PGN file imported successfully', 'success');
          this.router.navigate(['/study', res.data.id]);
        },
        error: () => {
          this.isLoading.set(false);
          this.toastService.show('Failed to import PGN file', 'error');
        }
      });
    };
    reader.onerror = () => {
      this.isLoading.set(false);
      this.toastService.show('Failed to read PGN file', 'error');
    };
    reader.readAsText(file);
    input.value = '';
  }

  deleteStudy(event: MouseEvent, study: Study) {
    event.stopPropagation();
    event.preventDefault();

    const dialogRef = this.dialog.open<boolean>(ConfirmDeleteDialogComponent, {
      data: {
        title: 'Delete PGN File',
        message: `Are you sure you want to delete "${study.name}"? This action cannot be undone.`,
        confirmText: 'Delete'
      },
      width: '400px',
      maxWidth: '90vw',
      backdropClass: ['bg-black/50']
    });

    dialogRef.closed.subscribe((confirmed) => {
      if (confirmed) {
        this.isLoading.set(true);
        this.studyService.deleteStudy(study.id).subscribe({
          next: () => {
            this.isLoading.set(false);
            this.toastService.show('PGN file deleted', 'success');
            this.refreshTrigger.update(v => v + 1);
          },
          error: () => {
            this.isLoading.set(false);
            this.toastService.show('Failed to delete PGN file', 'error');
          }
        });
      }
    });
  }

  createNewStudy() {
    const dialogRef = this.dialog.open<{ name: string; pgn?: string; visibility?: string; category?: string; orientation?: string }>(CreateStudyDialogComponent, {
      width: '450px',
      maxWidth: '95vw',
      backdropClass: ['bg-black/50'],
    });

    dialogRef.closed.subscribe((result) => {
      if (result && (result.name || result.pgn)) {
        this.isLoading.set(true);
        this.studyService.createStudy(
          result.name || 'Untitled Study',
          '',
          result.visibility || 'private',
          result.category || 'general',
          result.orientation || 'white',
          result.pgn
        ).subscribe({
          next: (res) => {
            this.isLoading.set(false);
            this.router.navigate(['/study', res.data.id]);
          },
          error: (err) => {
            this.isLoading.set(false);
            this.toastService.show('Failed to create study', 'error');
          }
        });
      }
    });
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  formatRelativeTime(dateStr: string): string {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diffMs = now - then;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 30) return `${diffDays}d ago`;
    return this.formatDate(dateStr);
  }

  getStudyFinalPosition(study: Study): { fen: string; lastMove: Key[] | null } {
    let lastMove: Key[] | null = null;
    const uci = study.preview_last_move;
    if (uci && uci.length >= 4) {
      lastMove = [uci.substring(0, 2) as Key, uci.substring(2, 4) as Key];
    }

    return {
      fen: study.preview_fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      lastMove
    };
  }
}

