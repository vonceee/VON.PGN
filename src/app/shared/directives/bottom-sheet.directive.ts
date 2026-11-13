import {
  Directive,
  ElementRef,
  Input,
  Output,
  EventEmitter,
  OnInit,
  OnDestroy,
  inject,
  PLATFORM_ID,
  HostBinding,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface DialogRefLike {
  close: (result?: any) => void;
}

@Directive({
  selector: '[appBottomSheet]',
  standalone: true,
})
export class BottomSheetDirective implements OnInit, OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  private platformId = inject(PLATFORM_ID);

  @Input() dialogRef?: DialogRefLike;
  @Output() dismiss = new EventEmitter<void>();

  @HostBinding('class.mobile-bottom-sheet') isBottomSheetClass = true;

  private startY = 0;
  private currentY = 0;
  private startTime = 0;
  private isDragging = false;
  private canDrag = false;

  private boundTouchStart = this.onTouchStart.bind(this);
  private boundTouchMove = this.onTouchMove.bind(this);
  private boundTouchEnd = this.onTouchEnd.bind(this);

  ngOnInit() {
    if (!isPlatformBrowser(this.platformId)) return;

    const element = this.el.nativeElement;
    element.addEventListener('touchstart', this.boundTouchStart, { passive: true });
    element.addEventListener('touchmove', this.boundTouchMove, { passive: false });
    element.addEventListener('touchend', this.boundTouchEnd, { passive: true });
    element.addEventListener('touchcancel', this.boundTouchEnd, { passive: true });
  }

  ngOnDestroy() {
    if (!isPlatformBrowser(this.platformId)) return;

    const element = this.el.nativeElement;
    element.removeEventListener('touchstart', this.boundTouchStart);
    element.removeEventListener('touchmove', this.boundTouchMove);
    element.removeEventListener('touchend', this.boundTouchEnd);
    element.removeEventListener('touchcancel', this.boundTouchEnd);
  }

  private isMobile(): boolean {
    return window.innerWidth < 768;
  }

  private onTouchStart(event: TouchEvent) {
    if (!this.isMobile() || event.touches.length !== 1) return;

    const element = this.el.nativeElement;
    const touch = event.touches[0];
    const rect = element.getBoundingClientRect();
    const touchRelativeY = touch.clientY - rect.top;

    // Allow dragging if touching the top header/handle area (first 70px)
    // OR if the sheet's scrollable container is at the very top (scrollTop <= 0)
    const isTopArea = touchRelativeY <= 70;
    const isScrolledToTop = element.scrollTop <= 0;

    if (isTopArea || isScrolledToTop) {
      this.canDrag = true;
      this.startY = touch.clientY;
      this.currentY = touch.clientY;
      this.startTime = Date.now();
      this.isDragging = false;
    } else {
      this.canDrag = false;
    }
  }

  private onTouchMove(event: TouchEvent) {
    if (!this.canDrag || !this.isMobile() || event.touches.length !== 1) return;

    const touch = event.touches[0];
    const deltaY = touch.clientY - this.startY;

    // Only respond to downward dragging
    if (deltaY > 0) {
      this.isDragging = true;
      this.currentY = touch.clientY;

      const element = this.el.nativeElement;
      element.style.transition = 'none';
      element.style.transform = `translate3d(0, ${deltaY}px, 0)`;

      // Prevent parent rubber-band / background scroll when dragging down
      if (event.cancelable) {
        event.preventDefault();
      }
    } else {
      this.isDragging = false;
      this.el.nativeElement.style.transform = '';
    }
  }

  private onTouchEnd() {
    if (!this.canDrag || !this.isMobile()) return;

    const element = this.el.nativeElement;
    const deltaY = this.currentY - this.startY;
    const elapsedTime = Math.max(1, Date.now() - this.startTime);
    const velocity = deltaY / elapsedTime;

    this.canDrag = false;

    if (this.isDragging && (deltaY > 90 || (deltaY > 40 && velocity > 0.45))) {
      // User swiped down to dismiss
      element.style.transition = 'transform 0.22s cubic-bezier(0.2, 0, 0, 1)';
      element.style.transform = 'translate3d(0, 100%, 0)';

      setTimeout(() => {
        if (this.dialogRef) {
          this.dialogRef.close();
        }
        this.dismiss.emit();
      }, 200);
    } else if (this.isDragging) {
      // Snap back to open position
      element.style.transition = 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)';
      element.style.transform = 'translate3d(0, 0, 0)';

      setTimeout(() => {
        element.style.transition = '';
        element.style.transform = '';
      }, 250);
    }

    this.isDragging = false;
  }
}

