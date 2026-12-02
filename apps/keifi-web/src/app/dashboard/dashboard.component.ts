import { Component } from '@angular/core';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  template: `<p>داشبورد کیفی</p>`,
  host: { dir: 'rtl' },
})
export class DashboardComponent {}
