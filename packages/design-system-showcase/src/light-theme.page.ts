import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  ButtonComponent,
  InputComponent,
  TableComponent,
  CardComponent,
  AlertComponent,
  DialogComponent,
  MoneyDisplayComponent,
  WeightDisplayComponent,
  PurityDisplayComponent,
  PriceBreakdownComponent,
} from '@jip/design-system-angular';

/**
 * jip-light-theme-page — Light theme showcase page.
 * Renders every design-system component with the light theme (default :root).
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-light-theme-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ButtonComponent,
    InputComponent,
    TableComponent,
    CardComponent,
    AlertComponent,
    DialogComponent,
    MoneyDisplayComponent,
    WeightDisplayComponent,
    PurityDisplayComponent,
    PriceBreakdownComponent,
  ],
  templateUrl: './light-theme.page.html',
  styleUrl: './light-theme.page.scss',
})
export class LightThemePageComponent {
  readonly dialogOpen = signal(false);

  readonly tableColumns = [
    { key: 'item', label: 'کالا', align: 'start' as const },
    { key: 'weight', label: 'وزن', align: 'end' as const },
    { key: 'price', label: 'قیمت', align: 'end' as const },
  ];

  readonly tableRows = [
    { item: 'سنگ گوهار دلم', weight: '5.250', price: '12,500,000' },
    { item: 'سنگ یاقوت سرخ', weight: '3.100', price: '8,750,000' },
    { item: 'سنگ فیروزه نیشابور', weight: '2.450', price: '6,300,000' },
  ];

  openDialog(): void {
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    this.dialogOpen.set(false);
  }
}
