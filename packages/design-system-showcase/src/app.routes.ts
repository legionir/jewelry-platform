import type { Routes } from '@angular/router';
import { IndexPageComponent } from './index.page';
import { LightThemePageComponent } from './light-theme.page';
import { DarkThemePageComponent } from './dark-theme.page';
import { RtlPageComponent } from './rtl-page';
import { StateGalleryPageComponent } from './state-gallery.page';

export const routes: Routes = [
  { path: '', component: IndexPageComponent, pathMatch: 'full' },
  { path: 'light', component: LightThemePageComponent },
  { path: 'dark', component: DarkThemePageComponent },
  { path: 'rtl', component: RtlPageComponent },
  { path: 'states', component: StateGalleryPageComponent },
];
