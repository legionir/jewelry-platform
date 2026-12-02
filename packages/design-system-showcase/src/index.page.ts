import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { jipButton } from '@jip/design-system-angular';

/**
 * jip-index-page — Main showcase landing page.
 * Links to all showcase pages: light, dark, rtl, states.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-index-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './index.page.html',
  styleUrl: './index.page.scss',
})
export class IndexPageComponent {
  readonly pages = [
    { label: 'صفحه تم Light', link: 'light', description: 'تمام کامپوننت‌ها با تم روشن' },
    { label: 'صفحه تم Dark', link: 'dark', description: 'بررسی contraste با [data-theme="dark"]' },
    { label: 'صفحه RTL', link: 'rtl', description: 'چک تراز‌بندی، breadcrumb، navbar، table RTL' },
    { label: 'گالری حالت‌ها', link: 'states', description: 'loading, empty, error, success, warning, danger, unauthorized, skeleton' },
  ];
}
