import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

export type StatCardTone = 'default' | 'primary' | 'success' | 'warning' | 'danger';

/**
 * jip-stat-card — کارت شاخص عددی (KPI) برای داشبوردها و گزارش‌ها.
 *
 * برچسب، مقدار، توضیح کمکی و لحن رنگی از توکن‌های طراحی می‌آید.
 */
@Component({
  selector: 'jip-stat-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './stat-card.component.html',
  styleUrl: './stat-card.component.scss',
})
export class StatCardComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly label = input<string>('');
  readonly value = input<string>('');
  readonly hint = input<string>('');
  readonly tone = input<StatCardTone>('default');

  readonly cardClasses = computed(() => `jip-stat-card jip-stat-card--tone-${this.tone()}`);
}
