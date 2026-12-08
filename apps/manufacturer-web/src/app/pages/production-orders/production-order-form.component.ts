import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { InputComponent, SelectComponent, ButtonComponent, AlertComponent, TextareaComponent } from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import { PRODUCTION_PRIORITY_LABEL } from '../status-labels';

@Component({
  selector: 'app-production-order-form',
  standalone: true,
  imports: [CommonModule, RouterLink, InputComponent, SelectComponent, ButtonComponent, AlertComponent, TextareaComponent],
  templateUrl: './production-order-form.component.html',
  styleUrl: './production-order-form.component.scss',
})
export class ProductionOrderFormComponent {
  private readonly api = inject(ProductionApiService);
  private readonly router = inject(Router);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly code = signal('');
  readonly productId = signal('');
  readonly quantity = signal('');
  readonly requestedDate = signal(new Date().toISOString().slice(0, 16));
  readonly priority = signal('normal');
  readonly notes = signal('');

  readonly priorities = [
    ...Object.entries(PRODUCTION_PRIORITY_LABEL).map(([value, label]) => ({ value, label })),
  ];

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);

    if (!this.code().trim() || !this.productId().trim() || !this.quantity().trim()) {
      this.error.set('کد، محصول و تعداد الزامی هستند.');
      return;
    }
    const requested = new Date(this.requestedDate()).toISOString();

    this.saving.set(true);
    try {
      const order = await this.api.createProductionOrder({
        code: this.code().trim(),
        productId: this.productId().trim(),
        quantity: this.quantity().trim(),
        requestedDate: requested,
        priority: this.priority() as 'low' | 'normal' | 'high' | 'urgent',
        notes: this.notes().trim() || null,
      });
      await this.router.navigate(['/production-orders', order.id]);
    } catch {
      this.error.set('خطا در ایجاد دستور تولید.');
    } finally {
      this.saving.set(false);
    }
  }

  onCancel(): void {
    void this.router.navigate(['/production-orders']);
  }
}
