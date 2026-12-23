import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonComponent } from '../../primitives/button/button.component.js';

/**
 * jip-empty-state — حالت خالی استاندارد فهرست‌ها و بخش‌ها.
 *
 * آیکون اختیاری + عنوان + توضیح + دکمهٔ اقدام اختیاری. جایگزین یکدست
 * پیام‌های «موردی ثبت نشده است» پراکنده در صفحات.
 */
@Component({
  selector: 'jip-empty-state',
  standalone: true,
  imports: [CommonModule, ButtonComponent],
  templateUrl: './empty-state.component.html',
  styleUrl: './empty-state.component.scss',
})
export class EmptyStateComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly icon = input<string>('📭');
  readonly title = input<string>('موردی ثبت نشده است');
  readonly description = input<string>('');
  readonly actionLabel = input<string>('');
  readonly action = output<void>();
}
