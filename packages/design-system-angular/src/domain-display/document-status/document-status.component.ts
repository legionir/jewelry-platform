import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

type DocumentStatus = 'draft' | 'posted' | 'reversed';

/**
 * jip-document-status — Document status badge.
 *
 * Features: badge with status (draft/posted/reversed).
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-document-status',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './document-status.component.html',
  styleUrl: './document-status.component.scss',
})
export class DocumentStatusComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly status = input<DocumentStatus>('draft');
  readonly label = input<string>('');

  readonly statusClasses = computed(() => ['jip-document-status', 'jip-document-status--' + this.status()]);
  readonly statusLabel = computed(() => this.label() || this.statusLabelMap()[this.status()]);

  private statusLabelMap(): Record<DocumentStatus, string> {
    return {
      draft: 'پیش‌نویس',
      posted: 'ثبت‌شده',
      reversed: 'برگشت‌شده',
    };
  }
}