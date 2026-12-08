/**
 * Import context — adapter registry برای intake فایل‌های CSV/XLSX/JSON.
 *
 * هر adapter یک قالب مشخص را به آرایه‌ای از رکورد خام (Record<string, unknown>)
 * تبدیل می‌کند. انتخاب adapter بر اساس mime و سپس پسوند فایل انجام می‌شود؛
 * اگر هیچ adapterی نتواند تشخیص دهد، UnknownFormatError پرتاب می‌شود.
 */

import { UnknownFormatError, InvalidIntakePayloadError } from '../domain/errors.js';
import type { RawRecord } from '../domain/import-batch.js';

/** نتیجه تجزیه یک فایل ورودی. */
export interface IntakeParseResult {
  format: string;
  records: RawRecord[];
}

/** پورت adapter intake. */
export interface IntakeAdapter {
  /** نام قالب (csv | xlsx | json). */
  readonly format: string;
  /** mime typeهای قابل قبول (حتی با پارامتر مثل ;charset=utf-8). */
  readonly mimeTypes: readonly string[];
  /** پسوندهای قابل قبول (با نقطه، حروف کوچک). */
  readonly extensions: readonly string[];
  /** تجزیه محتوای فایل به رکوردهای خام. */
  parse(content: string): RawRecord[];
}

/** نرمال‌سازی mime: حذف پارامترها و فاصله‌ها، حروف کوچک. */
function normalizeMime(mime: string): string {
  return mime.split(';')[0]?.trim().toLowerCase() ?? '';
}

/** استخراج پسوند از نام فایل (حروف کوچک، با نقطه). */
export function fileExtension(filename: string): string {
  const index = filename.lastIndexOf('.');
  if (index < 0) {
    return '';
  }
  return filename.slice(index).toLowerCase();
}

/** registry adapterها با تشخیص بر اساس mime/extension. */
export class IntakeAdapterRegistry {
  private readonly adapters: IntakeAdapter[] = [];

  register(adapter: IntakeAdapter): void {
    this.adapters.push(adapter);
  }

  /** انتخاب adapter بر اساس mime و سپس پسوند؛ در صورت شکست UnknownFormatError. */
  resolve(mime?: string, filename?: string): IntakeAdapter {
    const normalizedMime = mime !== undefined ? normalizeMime(mime) : '';
    if (normalizedMime !== '') {
      const byMime = this.adapters.find((adapter) =>
        adapter.mimeTypes.includes(normalizedMime),
      );
      if (byMime !== undefined) {
        return byMime;
      }
    }
    if (filename !== undefined && filename !== '') {
      const ext = fileExtension(filename);
      const byExt = this.adapters.find((adapter) => adapter.extensions.includes(ext));
      if (byExt !== undefined) {
        return byExt;
      }
    }
    throw new UnknownFormatError(mime, filename);
  }

  /** تجزیه کامل: انتخاب adapter و اجرای آن با مدیریت خطای payload. */
  parseIntake(content: string, mime?: string, filename?: string): IntakeParseResult {
    const adapter = this.resolve(mime, filename);
    let records: RawRecord[];
    try {
      records = adapter.parse(content);
    } catch (error) {
      if (error instanceof InvalidIntakePayloadError) {
        throw error;
      }
      throw new InvalidIntakePayloadError(
        `تجزیه فایل ${adapter.format} ناموفق بود: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    return { format: adapter.format, records };
  }
}

/** adapter JSON: آرایه‌ای از objectها (یا یک object با فیلد آرایه‌ای items/rows/data). */
export class JsonIntakeAdapter implements IntakeAdapter {
  readonly format = 'json';
  readonly mimeTypes = ['application/json'] as const;
  readonly extensions = ['.json'] as const;

  parse(content: string): RawRecord[] {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new InvalidIntakePayloadError('محتوای JSON نامعتبر است.');
    }
    let array: unknown[];
    if (Array.isArray(parsed)) {
      array = parsed;
    } else if (parsed !== null && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      const candidate = ['items', 'rows', 'data'].find((key) => Array.isArray(record[key]));
      if (candidate === undefined) {
        throw new InvalidIntakePayloadError(
          'JSON باید آرایه‌ای از رکوردها یا objectی با فیلد آرایه‌ای items/rows/data باشد.',
        );
      }
      array = record[candidate] as unknown[];
    } else {
      throw new InvalidIntakePayloadError('JSON ورودی باید آرایه یا object باشد.');
    }
    return array.map((item, index) => ({
      row: index + 1,
      data: (item !== null && typeof item === 'object' ? item : { value: item }) as Record<
        string,
        unknown
      >,
    }));
  }
}

/** تجزیه ساده CSV با پشتیبانی از نقل‌قول دوتایی و کاما داخل فیلد. */
export function parseCsv(content: string): string[][] {
  const text = content.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      currentField += char;
      i += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (char === ',') {
      currentRow.push(currentField);
      currentField = '';
      i += 1;
      continue;
    }
    if (char === '\r') {
      i += 1;
      continue;
    }
    if (char === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
      continue;
    }
    currentField += char;
    i += 1;
  }
  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }
  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

/** adapter CSV: ردیف اول هدر است و کلیدهای رکورد از آن می‌آید. */
export class CsvIntakeAdapter implements IntakeAdapter {
  readonly format = 'csv';
  readonly mimeTypes = ['text/csv', 'application/csv'] as const;
  readonly extensions = ['.csv'] as const;

  parse(content: string): RawRecord[] {
    const rows = parseCsv(content);
    if (rows.length === 0) {
      return [];
    }
    const header = rows[0].map((cell) => cell.trim());
    return rows.slice(1).map((cells, index) => {
      const data: Record<string, unknown> = {};
      header.forEach((key, columnIndex) => {
        if (key !== '') {
          data[key] = cells[columnIndex] ?? '';
        }
      });
      return { row: index + 1, data };
    });
  }
}

/**
 * adapter XLSX بدون وابستگی خارجی: پشتیبانی از XLSX باز (XML خام) به‌صورت
 * SpreadsheetML 2003 (XML Spreadsheet با <Row>/<Cell>) که خروجی اکثر ابزارهای
 * مهاجرت است. فایل ZIP-based واقعی XLSX در این نسخه پشتیبانی نمی‌شود و خطای
 * payload نامعتبر می‌دهد (گرفتار در تست پوشش داده می‌شود).
 */
export class XlsxIntakeAdapter implements IntakeAdapter {
  readonly format = 'xlsx';
  readonly mimeTypes = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.ms-excel.sheet.macroenabled.12',
  ] as const;
  readonly extensions = ['.xlsx', '.xls'] as const;

  parse(content: string): RawRecord[] {
    const text = content.replace(/^\uFEFF/, '').trim();
    if (!text.startsWith('<')) {
      throw new InvalidIntakePayloadError(
        'فایل XLSX باید SpreadsheetML (XML) باشد؛ فایل ZIP-based در این نسخه پشتیبانی نمی‌شود.',
      );
    }
    const rows = this.parseSpreadsheetMl(text);
    if (rows.length === 0) {
      return [];
    }
    const header = rows[0].map((cell) => cell.trim());
    return rows.slice(1).map((cells, index) => {
      const data: Record<string, unknown> = {};
      header.forEach((key, columnIndex) => {
        if (key !== '') {
          data[key] = cells[columnIndex] ?? '';
        }
      });
      return { row: index + 1, data };
    });
  }

  /** تجزیه SpreadsheetML 2003: استخراج <Row>ها و <Cell>ها با Data. */
  private parseSpreadsheetMl(xml: string): string[][] {
    const rows: string[][] = [];
    const rowMatches = xml.matchAll(/<Row\b[^>]*>([\s\S]*?)<\/Row>/g);
    for (const rowMatch of rowMatches) {
      const rowXml = rowMatch[1];
      const cells: string[] = [];
      const cellMatches = rowXml.matchAll(/<Cell\b[^>]*>([\s\S]*?)<\/Cell>/g);
      for (const cellMatch of cellMatches) {
        const dataMatch = cellMatch[1].match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/);
        cells.push(dataMatch !== null ? this.decodeXml(dataMatch[1]) : '');
      }
      rows.push(cells);
    }
    return rows;
  }

  private decodeXml(value: string): string {
    return value
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }
}

/** ساخت registry پیش‌فرض با هر سه adapter. */
export function createDefaultIntakeRegistry(): IntakeAdapterRegistry {
  const registry = new IntakeAdapterRegistry();
  registry.register(new CsvIntakeAdapter());
  registry.register(new XlsxIntakeAdapter());
  registry.register(new JsonIntakeAdapter());
  return registry;
}
