import { Component, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterOutlet } from '@angular/router';
import { PermissionService, ProductionPermissions } from '../core/permission.guard';

@Component({
  selector: 'app-app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, CommonModule],
  templateUrl: './app-shell.component.html',
  styleUrls: ['./app-shell.component.scss'],
})
export class AppShellComponent {
  readonly sidebarOpen = signal(false);
  readonly ProductionPermissions = ProductionPermissions;
  readonly perms = inject(PermissionService);

  toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }
}
