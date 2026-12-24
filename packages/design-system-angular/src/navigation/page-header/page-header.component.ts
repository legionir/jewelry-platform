import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-page-header — سربرگ استاندارد صفحه: عنوان، زیرعنوان و اسلات اقدامات.
 *
 * در RTL عنوان در ابتدا و اقدامات در انتها قرار می‌گیرند؛ در عرض کم
 * اقدامات به خط بعد می‌روند.
 */
@Component({
  selector: 'jip-page-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.scss',
})
export class PageHeaderComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** سطح پیش‌فرض ۱ است تا هر صفحه دقیقاً یک <h1> داشته باشد (D-77). */
  readonly level = input<1 | 2>(1);
}
