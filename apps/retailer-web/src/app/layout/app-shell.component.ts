import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { NavbarComponent, SidebarComponent, BreadcrumbComponent, ToastContainerComponent, PageAnimateDirective } from '@jip/design-system-angular';
import { SubscriptionBannerComponent } from '@jip/subscription-banner';
import { AuthService } from '../core/auth.service';
import { PermissionService, RetailerPermissions } from '../core/permission.guard';

interface Crumb {
  label: string;
  link?: string;
}

const SECTION_NAMES: Record<string, string> = {
  dashboard: 'داشبورد',
  pos: 'صندوق',
  catalog: 'ویترین',
  products: 'محصولات',
  brands: 'برندها و دسته‌بندی‌ها',
  purchases: 'خریدها',
  repairs: 'تعمیرات',
  'custom-orders': 'سفارش‌های سفارشی',
  refunds: 'مرجوعی‌ها',
  finance: 'مالی',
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
    const R = RetailerPermissions;
    const items = [{ label: 'داشبورد', link: '/dashboard' }];
    if (this.perms.can(R.posSell)) items.push({ label: 'صندوق', link: '/pos' });
    if (this.perms.can(R.productsRead)) items.push({ label: 'ویترین', link: '/catalog' });
    if (this.perms.can(R.productsRead)) items.push({ label: 'محصولات', link: '/products' });
    if (this.perms.can(R.productsManage)) items.push({ label: 'برندها و دسته‌بندی‌ها', link: '/products/brands' });
    if (this.perms.can(R.purchasesRead)) items.push({ label: 'خریدها', link: '/purchases' });
    if (this.perms.can(R.repairsRead)) items.push({ label: 'تعمیرات', link: '/repairs' });
    if (this.perms.can(R.repairsManage)) items.push({ label: 'سفارش‌های سفارشی', link: '/custom-orders' });
    if (this.perms.can(R.posRefund)) items.push({ label: 'مرجوعی‌ها', link: '/refunds' });
    if (this.perms.can(R.reportsRead)) items.push({ label: 'مالی', link: '/finance' });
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
