import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SpinnerComponent } from '../spinner/spinner.component';

/**
 * jip-loading-state — حالت بارگذاری استاندارد یک بخش/صفحه.
 *
 * جایگزین wrapperهای دستی «state-loading» می‌شود: ناحیهٔ وسط‌چین با
 * aria-busy و jip-spinner داخلی. label و size به سپینر منتقل می‌شوند.
 */
@Component({
  selector: 'jip-loading-state',
  standalone: true,
  imports: [CommonModule, SpinnerComponent],
  templateUrl: './loading-state.component.html',
  styleUrl: './loading-state.component.scss',
})
export class LoadingStateComponent {
  readonly label = input<string>('در حال بارگذاری…');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
}
