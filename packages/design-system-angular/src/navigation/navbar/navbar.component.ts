import { Component, input, computed } from '@angular/core';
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
  readonly logo = input<string>('');
  readonly orgLabel = input<string>('سازمان');
  readonly searchPlaceholder = input<string>('جستجو...');
  readonly notificationsCount = input<number>(0);
  readonly accountLabel = input<string>('حساب کاربری');

  readonly navbarClasses = computed(() => ['jip-navbar']);
  readonly hasNotifications = computed(() => this.notificationsCount() > 0);
}