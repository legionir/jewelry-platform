import type { Routes } from '@angular/router';
import { AppShellComponent } from './layout/app-shell.component';
import { authGuard } from './core/auth.guard';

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
      { path: 'plans', loadComponent: () => import('./pages/plans/plans-list.component').then((m) => m.PlansListComponent) },
      { path: 'plans/new', loadComponent: () => import('./pages/plans/plan-form.component').then((m) => m.PlanFormComponent) },
      { path: 'plans/:id/edit', loadComponent: () => import('./pages/plans/plan-form.component').then((m) => m.PlanFormComponent) },
      { path: 'subscriptions', loadComponent: () => import('./pages/subscriptions/subscriptions-list.component').then((m) => m.SubscriptionsListComponent) },
      { path: 'subscriptions/:id', loadComponent: () => import('./pages/subscriptions/subscription-detail.component').then((m) => m.SubscriptionDetailComponent) },
      { path: 'invoices', loadComponent: () => import('./pages/invoices/invoices-list.component').then((m) => m.InvoicesListComponent) },
      { path: 'billing-reports', loadComponent: () => import('./pages/billing-reports/billing-reports.component').then((m) => m.BillingReportsComponent) },
      { path: 'tenants', loadComponent: () => import('./pages/tenants/tenants.component').then((m) => m.TenantsComponent) },
      { path: 'support', loadComponent: () => import('./pages/support/support.component').then((m) => m.SupportComponent) },
      { path: 'providers', loadComponent: () => import('./pages/providers/providers.component').then((m) => m.ProvidersComponent) },
      { path: 'audit', loadComponent: () => import('./pages/audit/audit.component').then((m) => m.AuditComponent) },
    ],
  },
];