import type { Routes } from '@angular/router';
import { AppShellComponent } from './layout/app-shell.component';
import { permissionGuard, RetailerPermissions } from './core/permission.guard';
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
 {
 path: 'pos',
 canActivate: [permissionGuard(RetailerPermissions.posSell)],
        loadComponent: () => import('./pages/pos/pos.component').then((m) => m.PosComponent),
 },
      {
 path: 'refunds',
 canActivate: [permissionGuard(RetailerPermissions.posRefund)],
 loadComponent: () => import('./pages/refunds/refunds.component').then((m) => m.RefundsComponent),
 },
 {
 path: 'repairs',
 canActivate: [permissionGuard(RetailerPermissions.repairsRead)],
 loadComponent: () => import('./pages/repairs/repairs.component').then((m) => m.RepairsComponent),
 },
 {
 path: 'custom-orders',
 canActivate: [permissionGuard(RetailerPermissions.repairsManage)],
 loadComponent: () => import('./pages/custom-orders/custom-orders.component').then((m) => m.CustomOrdersComponent),
 },
 {
 path: 'purchases',
 canActivate: [permissionGuard(RetailerPermissions.purchasesRead)],
 loadComponent: () => import('./pages/purchases/purchases.component').then((m) => m.PurchasesComponent),
 },
 {
        path: 'catalog',
 canActivate: [permissionGuard(RetailerPermissions.productsRead)],
 loadComponent: () => import('./pages/catalog/catalog.component').then((m) => m.CatalogComponent),
 },
      {
        path: 'products',
 canActivate: [permissionGuard(RetailerPermissions.productsRead)],
        children: [
          { path: '', loadComponent: () => import('./pages/products/products-list.component').then((m) => m.ProductsListComponent) },
          { path: 'new', canActivate: [permissionGuard(RetailerPermissions.productsManage)], loadComponent: () => import('./pages/products/product-form.component').then((m) => m.ProductFormComponent) },
          { path: 'brands', canActivate: [permissionGuard(RetailerPermissions.productsManage)], loadComponent: () => import('./pages/products/brands-categories.component').then((m) => m.BrandsCategoriesComponent) },
          { path: ':skuId', loadComponent: () => import('./pages/products/product-detail.component').then((m) => m.ProductDetailComponent) },
        ],
 },
 {
 path: 'finance',
 canActivate: [permissionGuard(RetailerPermissions.reportsRead)],
        loadComponent: () => import('./pages/finance/finance.component').then((m) => m.FinanceComponent),
 },
 ],
 },
];
