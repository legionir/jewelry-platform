import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  PageHeaderComponent,
  InputComponent,
  SelectComponent,
  ButtonComponent,
  AlertComponent,
  ConfirmDialogComponent,
  CardComponent,
  FormRowComponent,
  ToastService,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { OperationType } from '../../core/production-api.service';
import { KARIGAR_TYPE_LABEL, OPERATION_TYPE_OPTIONS } from '../status-labels';

@Component({
  selector: 'app-karigar-form',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    InputComponent,
    SelectComponent,
    ButtonComponent,
    AlertComponent,
    ConfirmDialogComponent,
    CardComponent,
    FormRowComponent,
  ],
  templateUrl: './karigar-form.component.html',
})
export class KarigarFormComponent {
  private readonly api = inject(ProductionApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly cancelOpen = signal(false);

  readonly code = signal('');
  readonly name = signal('');
  readonly type = signal('karigar');
  readonly phone = signal('');
  readonly skillsText = signal('');

  readonly types = Object.entries(KARIGAR_TYPE_LABEL).map(([value, label]) => ({ value, label }));

  /** مهارت‌های واردشده با کاما (فارسی یا انگلیسی) را به کدهای معتبر تبدیل می‌کند. */
  private parseSkills(): { values: OperationType[]; invalid: string[] } {
    const raw = this.skillsText().trim();
    if (raw.length === 0) {
      return { values: [], invalid: [] };
    }
    const tokens = raw
      .split(/[،,]/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    const values: OperationType[] = [];
    const invalid: string[] = [];
    for (const token of tokens) {
      const match = OPERATION_TYPE_OPTIONS.find((o) => o.value === token || o.label === token);
      if (match === undefined) {
        invalid.push(token);
      } else if (!values.includes(match.value as OperationType)) {
        values.push(match.value as OperationType);
      }
    }
    return { values, invalid };
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);

    if (!this.code().trim() || !this.name().trim()) {
      this.error.set('کد و نام الزامی هستند.');
      return;
    }
    const { values: skills, invalid } = this.parseSkills();
    if (invalid.length > 0) {
      this.error.set('مهارت ناشناخته: ' + invalid.join('، '));
      return;
    }

    this.saving.set(true);
    try {
      const karigar = await this.api.createKarigar({
        code: this.code().trim(),
        name: this.name().trim(),
        type: this.type() as 'karigar' | 'contractor',
        phone: this.phone().trim() || null,
        skills,
      });
      this.toast.success('پروفایل استادکار ساخته شد.');
      await this.router.navigate(['/karigars', karigar.id]);
    } catch {
      this.error.set('خطا در ایجاد پروفایل.');
      this.toast.error('خطا در ایجاد پروفایل.');
    } finally {
      this.saving.set(false);
    }
  }

  onCancel(): void {
    if (
      this.code().trim().length > 0 ||
      this.name().trim().length > 0 ||
      this.phone().trim().length > 0 ||
      this.skillsText().trim().length > 0
    ) {
      this.cancelOpen.set(true);
      return;
    }
    void this.router.navigate(['/karigars']);
  }

  confirmCancel(): void {
    this.cancelOpen.set(false);
    void this.router.navigate(['/karigars']);
  }
}
