import { Component, inject, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateJalali } from '@jip/formatting';
import {
  PageHeaderComponent,
  TableComponent,
  TableCellDirective,
  AlertComponent,
  CardComponent,
  LoadingStateComponent,
  ButtonComponent,
  BadgeComponent,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { KarigarProfile } from '../../core/production-api.service';
import { KARIGAR_TYPE_LABEL, OPERATION_TYPE_LABEL } from '../status-labels';
import { PermissionService, ProductionPermissions } from '../../core/permission.guard';

@Component({
  selector: 'app-karigars-list',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    TableComponent,
    TableCellDirective,
    AlertComponent,
    CardComponent,
    LoadingStateComponent,
    ButtonComponent,
    BadgeComponent,
  ],
  templateUrl: './karigars-list.component.html',
})
export class KarigarsListComponent {
  private readonly api = inject(ProductionApiService);
  readonly ProductionPermissions = ProductionPermissions;
  readonly perms = inject(PermissionService);

  readonly karigars = signal<KarigarProfile[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly columns = [
    { key: 'code', label: 'کد' },
    { key: 'name', label: 'نام' },
    { key: 'type', label: 'نوع' },
    { key: 'skills', label: 'مهارت‌ها' },
    { key: 'phone', label: 'تلفن' },
    { key: 'status', label: 'وضعیت' },
    { key: 'details', label: 'جزئیات' },
  ];

  readonly rows = computed(() =>
    this.karigars().map((k) => ({
      id: k.id,
      code: k.code,
      name: k.name,
      type: KARIGAR_TYPE_LABEL[k.type],
      skills: k.skills.length > 0 ? k.skills.map((s) => OPERATION_TYPE_LABEL[s] ?? s).join('، ') : '—',
      phone: k.phone ?? '—',
      active: k.active,
      statusLabel: k.active ? 'فعال' : 'غیرفعال',
      statusVariant: k.active ? 'success' : 'danger',
      createdAt: formatDateJalali(k.createdAt),
    })),
  );

  typeLabel(type: string): string {
    return KARIGAR_TYPE_LABEL[type as keyof typeof KARIGAR_TYPE_LABEL] ?? type;
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const page = await this.api.listKarigars();
      this.karigars.set(page.items);
    } catch {
      this.error.set('خطا در بارگذاری استادکارها. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }
}
