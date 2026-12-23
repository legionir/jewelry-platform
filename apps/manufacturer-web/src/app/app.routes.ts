import type { Routes } from '@angular/router';
import { AppShellComponent } from './layout/app-shell.component';
import { authGuard } from './core/auth.guard';
import { permissionGuard } from './core/permission.guard';
import { ProductionPermissions } from './core/permission.guard';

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
        path: 'production-orders',
        canActivate: [permissionGuard(ProductionPermissions.ordersList)],
        children: [
          { path: '', loadComponent: () => import('./pages/production-orders/production-orders-list.component').then((m) => m.ProductionOrdersListComponent) },
          { path: 'new', loadComponent: () => import('./pages/production-orders/production-order-form.component').then((m) => m.ProductionOrderFormComponent) },
          { path: ':id', loadComponent: () => import('./pages/production-orders/production-order-detail.component').then((m) => m.ProductionOrderDetailComponent) },
        ],
      },
      {
        path: 'work-orders',
        canActivate: [permissionGuard(ProductionPermissions.workOrdersList)],
        children: [
          { path: '', loadComponent: () => import('./pages/work-orders/work-orders-list.component').then((m) => m.WorkOrdersListComponent) },
          { path: ':id', loadComponent: () => import('./pages/work-orders/work-order-detail.component').then((m) => m.WorkOrderDetailComponent) },
        ],
      },
      {
        path: 'job-tickets',
        canActivate: [permissionGuard(ProductionPermissions.jobTicketsList)],
        children: [
          { path: '', loadComponent: () => import('./pages/job-tickets/job-tickets-list.component').then((m) => m.JobTicketsListComponent) },
          { path: ':id', loadComponent: () => import('./pages/job-tickets/job-ticket-detail.component').then((m) => m.JobTicketDetailComponent) },
        ],
      },
      {
        path: 'karigars',
        canActivate: [permissionGuard(ProductionPermissions.karigarsList)],
        children: [
          { path: '', loadComponent: () => import('./pages/karigars/karigars-list.component').then((m) => m.KarigarsListComponent) },
          { path: 'new', loadComponent: () => import('./pages/karigars/karigar-form.component').then((m) => m.KarigarFormComponent) },
          { path: ':id', loadComponent: () => import('./pages/karigars/karigar-detail.component').then((m) => m.KarigarDetailComponent) },
        ],
      },
    ],
  },
];
