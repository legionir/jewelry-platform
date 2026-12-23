import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { NavbarComponent, SidebarComponent, BreadcrumbComponent, ToastContainerComponent, PageAnimateDirective } from '@jip/design-system-angular';
import { SubscriptionBannerComponent } from '@jip/subscription-banner';
import { AuthService } from '../core/auth.service';
import { PermissionService, WholesalerPermissions } from '../core/permission.guard';

interface Crumb {
  label: string;
  link?: string;
}

const SECTION_NAMES: Record<string, string> = {
  dashboard: 'داشبورد',
  rfqs: 'استعلام‌ها',
  quotations: 'پیش‌فاکتورها',
  'purchase-orders': 'سفارش‌های خرید',
  'sales-orders': 'سفارش‌های فروش',
  shipments: 'محموله‌ها',
};

@Component({
  selector: 'app-app-shell',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, SidebarComponent, BreadcrumbComponent, ToastContainerComponent, PageAnimateDirective, SubscriptionBannerComponent],
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  readonly perms = inject(PermissionService);
  readonly narrow = signal(false);
  readonly drawerOpen = signal(false);
  readonly crumbs = signal<Crumb[]>([{ label: 'خانه', link: '/' }]);

  readonly navItems = computed(() => {
    const W = WholesalerPermissions;
    const items = [{ label: 'داشبورد', link: '/dashboard' }];
    if (this.perms.can(W.rfqsRead)) items.push({ label: 'استعلام‌ها', link: '/rfqs' });
    if (this.perms.can(W.quotationsRead)) items.push({ label: 'پیش‌فاکتورها', link: '/quotations' });
    if (this.perms.can(W.purchaseRead)) items.push({ label: 'سفارش‌های خرید', link: '/purchase-orders' });
    if (this.perms.can(W.salesRead)) items.push({ label: 'سفارش‌های فروش', link: '/sales-orders' });
    if (this.perms.can(W.shipmentsRead)) items.push({ label: 'محموله‌ها', link: '/shipments' });
    return items;
  });

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(max-width: 900px)');
      this.narrow.set(mq.matches);
      mq.addEventListener('change', (e) => this.narrow.set(e.matches));
    }
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) {
        this.drawerOpen.set(false);
        this.updateCrumbs(e.urlAfterRedirects);
      }
    });
  }

  /** خروج: پاک کردن توکن‌ها و بازگشت به صفحه ورود. */
  async onLogout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }

  toggleMenu(): void {
    this.drawerOpen.update((v) => !v);
  }

  private updateCrumbs(url: string): void {
    const segs = url.split('?')[0].split('#')[0].split('/').filter(Boolean);
    const crumbs: Crumb[] = [{ label: 'خانه', link: '/' }];
    segs.forEach((s, i) => {
      const label = SECTION_NAMES[s] ?? (s.length > 12 ? 'جزئیات' : s);
      if (i === segs.length - 1) crumbs.push({ label });
      else crumbs.push({ label, link: '/' + segs.slice(0, i + 1).join('/') });
    });
    this.crumbs.set(crumbs);
  }
}
