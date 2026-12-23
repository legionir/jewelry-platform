import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { NavbarComponent, SidebarComponent, BreadcrumbComponent, ToastContainerComponent, PageAnimateDirective } from '@jip/design-system-angular';


interface Crumb {
  label: string;
  link?: string;
}

const SECTION_NAMES: Record<string, string> = {
  dashboard: 'داشبورد',
  plans: 'پلن‌ها',
  tenants: 'مستأجران',
  subscriptions: 'اشتراک‌ها',
  invoices: 'فاکتورها',
  'billing-reports': 'گزارش‌های مالی',
  support: 'پشتیبانی',
  providers: 'ارائه‌دهندگان',
  audit: 'حسابرسی',
};

@Component({
  selector: 'app-app-shell',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, SidebarComponent, BreadcrumbComponent, ToastContainerComponent, PageAnimateDirective],
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly narrow = signal(false);
  readonly drawerOpen = signal(false);
  readonly crumbs = signal<Crumb[]>([{ label: 'خانه', link: '/' }]);

  readonly navItems = computed(() => {
    return [
      { label: 'داشبورد', link: '/dashboard' },
      { label: 'پلن‌ها', link: '/plans' },
      { label: 'مستأجران', link: '/tenants' },
      { label: 'اشتراک‌ها', link: '/subscriptions' },
      { label: 'فاکتورها', link: '/invoices' },
      { label: 'گزارش‌های مالی', link: '/billing-reports' },
      { label: 'پشتیبانی', link: '/support' },
      { label: 'ارائه‌دهندگان', link: '/providers' },
      { label: 'حسابرسی', link: '/audit' },
    ];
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
