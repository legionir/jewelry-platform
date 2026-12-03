import { Routes } from '@angular/router';
import { AppShellComponent } from './layout/app-shell.component';

export const routes: Routes = [
  {
    path: '',
    component: AppShellComponent,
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
    ],
  },
];
