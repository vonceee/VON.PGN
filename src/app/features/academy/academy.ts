import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-academy',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './academy.html',
  styleUrl: './academy.css',
})
export class AcademyComponent {
  activeWeek = signal(1);
  activeFaq = signal<number | null>(null);

  toggleFaq(index: number) {
    if (this.activeFaq() === index) {
      this.activeFaq.set(null);
    } else {
      this.activeFaq.set(index);
    }
  }

  scrollToOverview() {
    const overview = document.getElementById('academy-overview');
    if (overview) {
      overview.scrollIntoView({ behavior: 'smooth' });
    }
  }

  scrollToPrograms() {
    const element = document.getElementById('programs-section');
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  }
}

