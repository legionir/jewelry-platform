import type { Routes } from '@angular/router';
import { AppShellComponent } from './layout/app-shell.component';
import { authGuard } from './core/auth.guard';
import { permissionGuard, WholesalerPermissions } from './core/permission.guard';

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
        path: 'rfqs',
        canActivate: [permissionGuard(WholesalerPermissions.rfqsRead)],
        loadComponent: () => import('./pages/rfqs/rfqs.component').then((m) => m.RfqsComponent),
      },
      {
        path: 'quotations',
        canActivate: [permissionGuard(WholesalerPermissions.quotationsRead)],
        loadComponent: () => import('./pages/quotations/quotations.component').then((m) => m.QuotationsComponent),
      },
      {
        path: 'purchase-orders',
        canActivate: [permissionGuard(WholesalerPermissions.purchaseRead)],
        loadComponent: () => import('./pages/purchase-orders/purchase-orders.component').then((m) => m.PurchaseOrdersComponent),
      },
      {
        path: 'sales-orders',
        canActivate: [permissionGuard(WholesalerPermissions.salesRead)],
        loadComponent: () => import('./pages/sales-orders/sales-orders.component').then((m) => m.SalesOrdersComponent),
      },
      {
        path: 'shipments',
        canActivate: [permissionGuard(WholesalerPermissions.shipmentsRead)],
        loadComponent: () => import('./pages/shipments/shipments.component').then((m) => m.ShipmentsComponent),
      },
    ],
  },
];
