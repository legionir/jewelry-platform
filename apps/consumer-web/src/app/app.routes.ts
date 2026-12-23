import type { Routes } from '@angular/router';
import { AppShellComponent } from './layout/app-shell.component';
import { authGuard } from './core/auth.guard';
import { consumerPageGuard } from './core/consumer-page.guard';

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
      { path: 'orders', loadComponent: () => import('./pages/orders/orders-page.component').then((m) => m.OrdersPageComponent), canActivate: [consumerPageGuard] },
      {
        path: 'catalog',
        loadComponent: () => import('./pages/catalog/catalog-page.component').then((m) => m.CatalogPageComponent),
        canActivate: [consumerPageGuard],
      },
      {
        path: 'catalog/:sku',
        loadComponent: () => import('./pages/catalog/product-detail-page.component').then((m) => m.ProductDetailPageComponent),
        canActivate: [consumerPageGuard],
      },
      {
        path: 'sellers',
        loadComponent: () => import('./pages/sellers/sellers.component').then((m) => m.SellersComponent),
        canActivate: [consumerPageGuard],
      },
      {
        path: 'sellers/:orgId',
        loadComponent: () => import('./pages/sellers/seller-detail.component').then((m) => m.SellerDetailPageComponent),
        canActivate: [consumerPageGuard],
      },
      {
        path: 'inquiry',
        loadComponent: () => import('./pages/inquiry/inquiry.component').then((m) => m.InquiryComponent),
        canActivate: [consumerPageGuard],
      },
      {
        path: 'favorites',
        loadComponent: () => import('./pages/favorites/favorites.component').then((m) => m.FavoritesComponent),
        canActivate: [consumerPageGuard],
      },
    ],
  },
];
