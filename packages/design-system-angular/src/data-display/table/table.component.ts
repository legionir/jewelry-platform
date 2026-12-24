import { Component, Directive, TemplateRef, computed, contentChildren, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface TableColumn {
  key: string;
  label: string;
  align?: 'start' | 'center' | 'end';
}

/** Any row shape; cell values are read by column key, projected cells receive the whole row. */
export type TableRow = Record<string, unknown>;

/**
 * jipCell — projects a custom cell template into jip-table for a given column key.
 * The template receives the row as its implicit context: `let-row`.
 *
 *   <jip-table [columns]="cols" [rows]="rows()">
 *     <ng-template jipCell="actions" let-row>
 *       <jip-button (clicked)="act(row.id)">اقدام</jip-button>
 *     </ng-template>
 *   </jip-table>
 */
@Directive({ selector: 'ng-template[jipCell]', standalone: true })
export class TableCellDirective {
  readonly key = input.required<string>({ alias: 'jipCell' });
  readonly template = inject(TemplateRef) as TemplateRef<unknown>;
}

/**
 * jip-table — Responsive data table.
 *
 * Features: responsive, striped, header with scope, empty-state, aria-caption.
 * Cells may be plain values by column key or projected templates (`ng-template[jipCell]`).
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
  readonly rows = input<readonly unknown[]>([]);
  readonly striped = input(true);
  readonly emptyMessage = input<string>('رکوردی یافت نشد');

  private readonly cellDirectives = contentChildren(TableCellDirective);
  private readonly cells = computed(() => {
    const map = new Map<string, TemplateRef<unknown>>();
    for (const d of this.cellDirectives()) map.set(d.key(), d.template);
    return map;
  });

  readonly tableClasses = computed(() => {
    const parts = ['jip-table'];
    if (this.striped()) parts.push('jip-table--striped');
    return parts.join(' ');
  });
  readonly hasRows = computed(() => this.rows().length > 0);

  /** Projected cell template for a column key, if the page supplied one. */
  cellTemplate(key: string): TemplateRef<unknown> | null {
    return this.cells().get(key) ?? null;
  }

  /** Plain-text cell value for a column key (numbers kept numeric, null/undefined as empty). */
  cellValue(row: unknown, key: string): string | number {
    const value = (row as TableRow | null | undefined)?.[key];
    if (value === null || value === undefined) return '';
    return typeof value === 'number' ? value : String(value);
  }
}
