import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

/**
 * jip-navbar — Top app bar.
 *
 * Features: topbar with logo, org/branch selector, search, notifications, help, account.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-navbar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
})
export class NavbarComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly logo = input<string>('');
  readonly orgLabel = input<string>('سازمان');
  readonly brandLabel = input<string>('');
  readonly searchPlaceholder = input<string>('جستجو...');
  readonly notificationsCount = input<number>(0);
  readonly accountLabel = input<string>('حساب کاربری');
  /** برچسب دکمه خروج؛ خالی = دکمه نمایش داده نمی‌شود. */
  readonly logoutLabel = input<string>('خروج');
  readonly searchChange = output<string>();
  readonly logout = output<void>();

  readonly navbarClasses = computed(() => ['jip-navbar']);
  readonly hasNotifications = computed(() => this.notificationsCount() > 0);

  onSearch(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchChange.emit(target.value);
  }
}