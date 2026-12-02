import { Component } from '@angular/core';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  template: `<p>داشبورد تولیدکننده</p>`,
  host: { dir: 'rtl' },
})
export class DashboardComponent {}
