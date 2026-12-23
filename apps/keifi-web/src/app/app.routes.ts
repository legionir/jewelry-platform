import type { Routes } from '@angular/router';
import { AppShellComponent } from './layout/app-shell.component';
import { authGuard } from './core/auth.guard';
import { permissionGuard, KeifiPermissions } from './core/permission.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./dashboard/dashboard.component').then((m) => m.DashboardComponent) },
      {
        path: 'trade-templates',
        canActivate: [permissionGuard(KeifiPermissions.templatesRead)],
        loadComponent: () => import('./pages/trade-templates/trade-templates.component').then((m) => m.TradeTemplatesComponent),
      },
      {
        path: 'trades',
        canActivate: [permissionGuard(KeifiPermissions.tradesRead)],
        loadComponent: () => import('./pages/trades/trades.component').then((m) => m.TradesComponent),
      },
      {
        path: 'pos',
        canActivate: [permissionGuard(KeifiPermissions.posRead)],
        loadComponent: () => import('./pages/pos/pos.component').then((m) => m.PosComponent),
      },
      {
        path: 'repairs',
        canActivate: [permissionGuard(KeifiPermissions.repairsRead)],
        loadComponent: () => import('./pages/repairs/repairs.component').then((m) => m.RepairsComponent),
      },
    ],
  },
];
