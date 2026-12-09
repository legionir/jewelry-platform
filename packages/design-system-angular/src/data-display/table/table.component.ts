import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

interface TableColumn {
  key: string;
  label: string;
  align?: 'start' | 'center' | 'end';
}

interface TableRow {
  [key: string]: string | number;
}

/**
 * jip-table — Responsive data table.
 *
 * Features: responsive, striped, header with scope, empty-state, aria-caption.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-table',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './table.component.html',
  styleUrl: './table.component.scss',
})
export class TableComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly caption = input<string>('');
  readonly columns = input<TableColumn[]>([]);
  readonly rows = input<TableRow[]>([]);
  readonly striped = input(true);
  readonly emptyMessage = input<string>('رکوردی یافت نشد');

  readonly tableClasses = computed(() => {
    const parts = ['jip-table'];
    if (this.striped()) parts.push('jip-table--striped');
    return parts.join(' ');
  });
  readonly hasRows = computed(() => this.rows().length > 0);
}