import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { InputComponent, SelectComponent, ButtonComponent, AlertComponent } from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { OperationType } from '../../core/production-api.service';
import { KARIGAR_TYPE_LABEL, OPERATION_TYPE_OPTIONS } from '../status-labels';

@Component({
  selector: 'app-karigar-form',
  standalone: true,
  imports: [CommonModule, RouterLink, InputComponent, SelectComponent, ButtonComponent, AlertComponent],
  templateUrl: './karigar-form.component.html',
  styleUrl: './karigar-form.component.scss',
})
export class KarigarFormComponent {
  private readonly api = inject(ProductionApiService);
  private readonly router = inject(Router);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly code = signal('');
  readonly name = signal('');
  readonly type = signal('karigar');
  readonly phone = signal('');

  readonly types = Object.entries(KARIGAR_TYPE_LABEL).map(([value, label]) => ({ value, label }));

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);

    if (!this.code().trim() || !this.name().trim()) {
      this.error.set('کد و نام الزامی هستند.');
      return;
    }

    this.saving.set(true);
    try {
      const karigar = await this.api.createKarigar({
        code: this.code().trim(),
        name: this.name().trim(),
        type: this.type() as 'karigar' | 'contractor',
        phone: this.phone().trim() || null,
        skills: OPERATION_TYPE_OPTIONS.map((o) => o.value as OperationType).slice(0, 0),
      });
      await this.router.navigate(['/karigars', karigar.id]);
    } catch {
      this.error.set('خطا در ایجاد پروفایل.');
    } finally {
      this.saving.set(false);
    }
  }

  onCancel(): void {
    void this.router.navigate(['/karigars']);
  }
}
