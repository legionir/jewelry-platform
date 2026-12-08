/**
 * Keifi context — entity قالب معامله (trade template).
 *
 * قالب معامله per-tenant است: هر سازمان قالب‌های خودش را تعریف می‌کند و هسته
 * (core) فورک نمی‌شود؛ فیلدهای اختصاصی در `fields` به‌صورت تعریف داده‌محور
 * نگه داشته می‌شوند.
 */

/** انواع فیلد پشتیبانی‌شده در قالب معامله. */
export const TemplateFieldType = {
  Text: 'text',
  Number: 'number',
  Money: 'money',
  Weight: 'weight',
  Fineness: 'fineness',
  Date: 'date',
  Boolean: 'boolean',
} as const;

export type TemplateFieldType = (typeof TemplateFieldType)[keyof typeof TemplateFieldType];

/** تعریف یک فیلد اختصاصی قالب. */
export interface TemplateField {
  readonly name: string;
  readonly type: TemplateFieldType;
  readonly required: boolean;
}

/** entity قالب معامله. */
export interface TradeTemplate {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly title: string;
  readonly fields: readonly TemplateField[];
  readonly active: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** داده لازم برای ساخت قالب معامله جدید. */
export interface CreateTradeTemplateInput {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly title: string;
  readonly fields?: readonly TemplateField[];
  readonly active?: boolean;
  readonly createdAt?: Date;
}

/** ساخت قالب معامله جدید (بدون side-effect). */
export function createTradeTemplate(input: CreateTradeTemplateInput): TradeTemplate {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId,
    code: input.code,
    title: input.title,
    fields: input.fields ?? [],
    active: input.active ?? true,
    createdAt: now,
    updatedAt: now,
  };
}

/** اعتبارسنجی مقادیر فیلدها بر اساس تعریف قالب (بدون side-effect). */
export function validateTemplateValues(
  template: TradeTemplate,
  values: Record<string, unknown>,
): void {
  const defined = new Map(template.fields.map((f) => [f.name, f]));

  for (const [name, value] of Object.entries(values)) {
    const field = defined.get(name);
    if (!field) {
      throw new Error(`UNKNOWN_TEMPLATE_FIELD:${name}`);
    }
    if (!checkType(field.type, value)) {
      throw new Error(`INVALID_TEMPLATE_FIELD_VALUE:${name}:${field.type}`);
    }
  }

  for (const field of template.fields) {
    if (field.required && (values[field.name] === undefined || values[field.name] === null)) {
      throw new Error(`TEMPLATE_FIELD_REQUIRED:${field.name}`);
    }
  }
}

/** بررسی سازگاری نوع مقدار با نوع فیلد. */
function checkType(type: TemplateFieldType, value: unknown): boolean {
  switch (type) {
    case TemplateFieldType.Text:
      return typeof value === 'string';
    case TemplateFieldType.Number:
      return typeof value === 'number' && Number.isFinite(value);
    case TemplateFieldType.Money:
    case TemplateFieldType.Weight:
      return typeof value === 'string' && /^\d+(\.\d+)?$/.test(value);
    case TemplateFieldType.Fineness:
      return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1000;
    case TemplateFieldType.Date:
      return typeof value === 'string' && !Number.isNaN(Date.parse(value));
    case TemplateFieldType.Boolean:
      return typeof value === 'boolean';
    default:
      return false;
  }
}
