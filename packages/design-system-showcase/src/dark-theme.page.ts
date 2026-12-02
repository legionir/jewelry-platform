import { Component } from '@angular/core';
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
 * jip-dark-theme-page — Dark theme showcase page.
 * Renders every design-system component with [data-theme="dark"] on the root.
 * Contrast is verified via semantic token pairs (surface/on-surface, primary/on-primary, etc.).
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-dark-theme-page',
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
  templateUrl: './dark-theme.page.html',
  styleUrl: './dark-theme.page.scss',
})
export class DarkThemePageComponent {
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

  readonly priceBreakdownRows = [
    { label: 'قیمت پایه', amount: 15000000 },
    { label: 'مزد کار', amount: 2500000 },
    { label: 'مالیات', amount: 1000000 },
  ];
}
