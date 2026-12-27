import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  PageHeaderComponent,
  InputComponent,
  SelectComponent,
  ButtonComponent,
  AlertComponent,
  TextareaComponent,
  ConfirmDialogComponent,
  CardComponent,
  FormRowComponent,
  ToastService,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import { PRODUCTION_PRIORITY_LABEL } from '../status-labels';

@Component({
  selector: 'app-production-order-form',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    InputComponent,
    SelectComponent,
    ButtonComponent,
    AlertComponent,
    TextareaComponent,
    ConfirmDialogComponent,
    CardComponent,
    FormRowComponent,
  ],
  templateUrl: './production-order-form.component.html',
})
export class ProductionOrderFormComponent {
  private readonly api = inject(ProductionApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelOpen = signal(false);

  readonly code = signal('');
  readonly productId = signal('');
  readonly quantity = signal('');
  readonly requestedDate = signal(new Date().toISOString().slice(0, 16));
  readonly priority = signal('normal');
  readonly notes = signal('');

  readonly priorities = [
    ...Object.entries(PRODUCTION_PRIORITY_LABEL)
      .filter(([value]) => value !== 'low')
      .map(([value, label]) => ({ value, label })),
  ];

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);

    if (!this.code().trim() || !this.productId().trim() || !this.quantity().trim()) {
      this.error.set('کد، شناسه محصول و تعداد الزامی هستند.');
      return;
    }
    const parsed = new Date(this.requestedDate());
    if (Number.isNaN(parsed.getTime())) {
      this.error.set('تاریخ درخواست معتبر نیست.');
      return;
    }

    this.saving.set(true);
    try {
      const order = await this.api.createProductionOrder({
        code: this.code().trim(),
        productId: this.productId().trim(),
        quantity: this.quantity().trim(),
        requestedDate: parsed.toISOString(),
        priority: this.priority() as 'low' | 'normal' | 'high' | 'urgent',
        notes: this.notes().trim() || null,
      });
      this.toast.success('دستور تولید ساخته شد.');
      await this.router.navigate(['/production-orders', order.id]);
    } catch {
      this.error.set('خطا در ایجاد دستور تولید.');
      this.toast.error('خطا در ایجاد دستور تولید.');
    } finally {
      this.saving.set(false);
    }
  }

  onCancel(): void {
    if (
      this.code().trim().length > 0 ||
      this.productId().trim().length > 0 ||
      this.quantity().trim().length > 0 ||
      this.notes().trim().length > 0
    ) {
      this.cancelOpen.set(true);
      return;
    }
    void this.router.navigate(['/production-orders']);
  }

  confirmCancel(): void {
    this.cancelOpen.set(false);
    void this.router.navigate(['/production-orders']);
  }
}
