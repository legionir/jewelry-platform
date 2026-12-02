import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  AlertComponent,
  SpinnerComponent,
  SkeletonComponent,
} from '@jip/design-system-angular';

/**
 * jip-state-gallery-page — State gallery showcase page.
 * States: loading, empty, error, success, warning, danger, unauthorized, skeleton.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-state-gallery-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AlertComponent, SpinnerComponent, SkeletonComponent],
  templateUrl: './state-gallery.page.html',
  styleUrl: './state-gallery.page.scss',
})
export class StateGalleryPageComponent {
  readonly states = [
    { key: 'loading', label: 'بارگذاری', icon: '⏳', description: 'در حال بارگذاری محتوای صفحه...' },
    { key: 'empty', label: 'خالی', icon: '📭', description: 'هیچ رکوردی یافت نشد.' },
    { key: 'error', label: 'خطا', icon: '❌', description: 'خطا در برقراری ارتباط با سرور.' },
    { key: 'success', label: 'موفق', icon: '✅', description: 'عملیات با موفقیت انجام شد.' },
    { key: 'warning', label: 'هشدار', icon: '⚠️', description: 'توجه: مقدار ورودی را بررسی کنید.' },
    { key: 'danger', label: 'خطر', icon: '🚫', description: 'دسترسی به این منبع مسدود است.' },
    { key: 'unauthorized', label: 'دسترسی-free', icon: '🔒', description: 'شما مجاز به مشاهده این صفحه نیستید.' },
    { key: 'skeleton', label: 'اسکلت', icon: '🦴', description: 'نمایش placeholder در حال بارگذاری.' },
  ];
}
