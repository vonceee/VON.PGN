import { Component, inject, signal, effect, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StudyFacade } from '../../../facade/study.facade';
import { TextAreaComponent } from '@shared/ui';

@Component({
  selector: 'app-study-annotate',
  standalone: true,
  imports: [CommonModule, FormsModule, TextAreaComponent],
  templateUrl: './study-annotate.component.html',
  host: {
    'class': 'flex flex-col min-h-0 overflow-hidden'
  }
})
export class StudyAnnotateComponent {
  public facade = inject(StudyFacade);
  private textArea = viewChild(TextAreaComponent);

  node = this.facade.currentNode;
  canEdit = this.facade.canEdit;

  comment = signal('');

  constructor() {
    effect(() => {
      const activeNode = this.node();
      if (activeNode) {
        this.comment.set(activeNode.comments && activeNode.comments.length > 0 ? activeNode.comments[0] : '');
      } else {
        const firstMove = this.facade.moveTree()[0];
        this.comment.set(firstMove && firstMove.preComments && firstMove.preComments.length > 0 ? firstMove.preComments[0] : '');
      }
    });

    effect(() => {
      this.facade.annotateFocusTrigger();
      setTimeout(() => {
        this.textArea()?.focusTextarea();
      }, 0);
    });
  }

  onEnterSubmit(event: KeyboardEvent) {
    event.preventDefault();
    this.onSave();
    this.facade.activeSection.set('chapters');
  }

  onSave() {
    if (!this.canEdit()) return;
    const activeNode = this.node();
    if (activeNode) {
      this.facade.saveAnnotation(activeNode, this.comment());
    } else if (this.facade.moveTree().length > 0) {
      this.facade.saveStartComment(this.comment());
    }
  }

  onCancel() {
    const activeNode = this.node();
    if (activeNode) {
      this.comment.set(activeNode.comments && activeNode.comments.length > 0 ? activeNode.comments[0] : '');
    } else {
      const firstMove = this.facade.moveTree()[0];
      this.comment.set(firstMove && firstMove.preComments && firstMove.preComments.length > 0 ? firstMove.preComments[0] : '');
    }
    this.facade.activeSection.set('chapters');
  }
}
