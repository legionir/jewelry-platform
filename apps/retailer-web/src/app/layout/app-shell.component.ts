import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { PermissionService, RetailerPermissions } from '../core/permission.guard';

@Component({
  selector: 'app-app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  templateUrl: './app-shell.component.html',
  styleUrls: ['./app-shell.component.scss'],
})
export class AppShellComponent {
  readonly sidebarOpen = signal(false);
  readonly perms = inject(PermissionService);
  readonly RetailerPermissions = RetailerPermissions;

  toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }
}
