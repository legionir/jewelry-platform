import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  BreadcrumbComponent,
  NavbarComponent,
  TableComponent,
} from '@jip/design-system-angular';

/**
 * jip-rtl-page — RTL showcase page.
 * dir="rtl" on root, logical CSS properties throughout.
 * Checks alignment, breadcrumb, navbar, table in RTL.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-rtl-page',
  standalone: true,
  imports: [CommonModule, RouterLink, BreadcrumbComponent, NavbarComponent, TableComponent],
  templateUrl: './rtl-page.html',
  styleUrl: './rtl-page.scss',
})
export class RtlPageComponent {
  readonly breadcrumbItems = [
    { label: 'خانه', link: '' },
    { label: 'نمایشگاه', link: '' },
    { label: 'صفحه RTL' },
  ];

  readonly tableColumns = [
    { key: 'field', label: 'فیلد', align: 'start' as const },
    { key: 'value', label: 'مقدار', align: 'end' as const },
    { key: 'dir', label: 'جهت', align: 'start' as const },
  ];

  readonly tableRows = [
    { field: 'متن فارسی', value: 'سلام', dir: 'rtl' },
    { field: 'متن لاتین', value: 'Latin', dir: 'ltr' },
    { field: 'شماره شناسه', value: '12345', dir: 'ltr' },
    { field: 'آدرس وب', value: 'https://example.com', dir: 'ltr' },
  ];
}
