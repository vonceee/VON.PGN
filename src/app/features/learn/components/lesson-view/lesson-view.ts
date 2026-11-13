import {
  Component,
  Input,
  Output,
  EventEmitter,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  OnChanges,
  SimpleChanges,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Course, LessonDetail } from '../../../../core/models/course.model';
import { InteractiveBoardComponent } from '../interactive-board/interactive-board.component';
import { UserService } from '../../../../core/services/user.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { LessonService } from '../../../../core/services/lesson.service';

@Component({
  selector: 'app-lesson-view',
  standalone: true,
  imports: [InteractiveBoardComponent, RouterLink],
  templateUrl: './lesson-view.html',
  styleUrl: './lesson-view.css',
})
export class LessonView implements AfterViewInit, OnDestroy, OnChanges, OnInit {
  userService = inject(UserService);
  authService = inject(AuthService);
  toastService = inject(ToastService);
  lessonService = inject(LessonService);
  router = inject(Router);
  @Input() courseData: Course | null = null;
  @Input() lessonData: LessonDetail | null = null;
  @Output() startCourse = new EventEmitter<string>();
  @Output() nextLesson = new EventEmitter<string>();
  @Output() prevLesson = new EventEmitter<string>();
  @Output() backToCourse = new EventEmitter<void>();

  @ViewChild('bottomTrigger') bottomTrigger!: ElementRef;

  private observer: IntersectionObserver | null = null;
  isCompleted = false;
  isTransitioning = signal(false);

  ngOnInit() {
    if (this.authService.isAuthenticated() && !this.userService.currentUser()) {
      this.userService.loadMyProfile().subscribe();
    }

    if (this.lessonService.allCourses().length === 0) {
      this.lessonService.loadAllCourses().subscribe();
    }
  }

  ngAfterViewInit() {
    this.setupObserver();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['lessonData'] && !changes['lessonData'].isFirstChange()) {
      this.isCompleted = false;
      this.setupObserver();
      this.triggerTransition();
    }
  }

  private triggerTransition() {
    this.isTransitioning.set(true);
    setTimeout(() => {
      this.isTransitioning.set(false);
    }, 250);
  }

  onStartCourse() {
    const firstLessonId = this.courseData?.chapters[0].lessons[0].id;
    if (firstLessonId) {
      this.startCourse.emit(firstLessonId);
    }
  }

  get isAlreadyCompleted(): boolean {
    const user = this.userService.currentUser();
    const lessonId = this.lessonData?.id;

    if (!user || !lessonId) return false;

    return user.progress.completedLessonIds.includes(lessonId);
  }

  get isLastLesson(): boolean {
    if (!this.courseData || !this.lessonData) return false;
    const allLessons = this.courseData.chapters.flatMap((c) => c.lessons);
    if (!allLessons.length) return false;
    return allLessons[allLessons.length - 1].id === this.lessonData.id;
  }

  get isFirstLesson(): boolean {
    if (!this.courseData || !this.lessonData) return false;
    const allLessons = this.courseData.chapters.flatMap((c) => c.lessons);
    if (!allLessons.length) return false;
    return allLessons[0].id === this.lessonData.id;
  }

  get suggestedCourses() {
    return this.lessonService.allCourses()
      .filter(c => c.id !== this.courseData?.id)
      .slice(0, 3);
  }

  getStripedDescription(html: string) {
    return this.stripHtml(html);
  }

  private setupObserver() {
    if (this.observer) this.observer.disconnect();

    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        const triggerDiv = entries[0];

        if (
          triggerDiv.isIntersecting &&
          !this.isAlreadyCompleted &&
          !this.isCompleted &&
          this.lessonData?.id &&
          this.authService.isAuthenticated()
        ) {
          this.finishLecture(this.lessonData.id);
        }
      },
      { threshold: 0.1 },
    );

    setTimeout(() => {
      if (this.bottomTrigger) {
        this.observer?.observe(this.bottomTrigger.nativeElement);
      }
    }, 100);
  }

  private finishLecture(lessonId: string) {
    this.isCompleted = true;

    this.userService.completeLecture(lessonId).subscribe({
      next: (response) => {
        if (response.new_badges && response.new_badges.length > 0) {
          response.new_badges.forEach((badge: any) => {
            this.toastService.show(`🏆 Badge Unlocked: ${badge.name}!`, 'achievement', 5000);
          });
        }

        this.observer?.disconnect();
      },
    });
  }

  /** convenience getter used in tests/template */
  get isLoggedIn() {
    return this.authService.isAuthenticated();
  }

  /**
   * Functions for Progress Bar, (Completed Chapters / Total Chapters) * 100 )
   */
  get chapterCount() {
    return this.courseData?.chapters.length ?? 0;
  }

  get progressPercent() {
    const course = this.courseData;
    const userProfile = this.userService.currentUser();

    if (!course || !userProfile) return 0;

    const allLessonIds = course.chapters.flatMap((chapter) =>
      chapter.lessons.map((lesson) => lesson.id),
    );

    const totalLessons = allLessonIds.length;
    if (totalLessons === 0) return 0;

    const completedCount = allLessonIds.filter((id) =>
      userProfile.progress.completedLessonIds.includes(id),
    ).length;

    return Math.round((completedCount / totalLessons) * 100);
  }

  /**
   * Functions for Meta Data, Course Overview
   */
  get chapters() {
    return this.courseData?.chapters.slice().sort((a, b) => a.order - b.order) ?? [];
  }

  get estimatedTime() {
    const mins = this.chapterCount * 10;
    return `${mins} min`;
  }

  get difficulty() {
    const c = this.chapterCount;
    if (c < 10) return 'Beginner';
    if (c < 20) return 'Intermediate';
    return 'Advanced';
  }

  get prerequisites() {
    return this.courseData?.prerequisites ?? ['none']; // TODO
  }

  ngOnDestroy() {
    this.observer?.disconnect();
  }

  private stripHtml(html: string): string {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  }

  /**
   * Functions for Navigation
   */
  onNext() {
    this.nextLesson.emit();
  }
  onPrev() {
    this.prevLesson.emit();
  }
  onFinish() {
    this.router.navigate(['/roadmap']);
  }
}

