import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-form-row — گروه فیلدهای فرم در یک پنل شبکه‌ای واکنش‌گرا.
 *
 * جایگزین div دستی «form-row» می‌شود: شبکهٔ auto-fit با minmax ۱۸۰px،
 * پس‌زمینهٔ فرورفته و حاشیهٔ خط‌چین، فقط با توکن‌های معنایی.
 */
@Component({
  selector: 'jip-form-row',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './form-row.component.html',
  styleUrl: './form-row.component.scss',
})
export class FormRowComponent {}
