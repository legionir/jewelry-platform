import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatDateJalali } from '@jip/formatting';
import { PlatformApiService } from '../../core/platform-api.service';
import type { AdminAuditView } from '../../core/platform-api.service';
import { auditActionLabel } from '../status-labels';

/** ردپای حسابرسی اقدام‌های مدیریتی با پالایش کنشگر/کنش. */
@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [
    AlertComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './audit.component.html',
  host: { dir: 'rtl' },
})
export class AuditComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly columns: TableColumn[] = [
    { key: 'at', label: 'زمان' },
    { key: 'actor', label: 'کنشگر' },
    { key: 'action', label: 'اقدام' },
    { key: 'target', label: 'موجودیت' },
    { key: 'detail', label: 'جزئیات' },
  ];
  readonly entries = signal<AdminAuditView[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly actor = signal('');
  readonly action = signal('');

  ngOnInit(): void {
    void this.refresh();
  }

  formatAt(at: string): string {
    return formatDateJalali(at, { hour: '2-digit', minute: '2-digit' });
  }

  actionLabel(action: string): string {
    return auditActionLabel(action);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.entries.set(await this.api.listAudit({ actorOrg: this.actor(), action: this.action(), limit: 200 }));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }
}
