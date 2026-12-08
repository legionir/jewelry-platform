/**
 * Keifi context — use case «ثبت قالب معامله».
 */

import { createTradeTemplate, type TradeTemplate } from '../domain/trade-template.js';
import { DuplicateTemplateCodeError } from '../domain/errors.js';
import type { TemplateField } from '../domain/trade-template.js';
import type {
  TradeTemplateRepository,
  Clock,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case. */
export interface CreateTradeTemplateDeps {
  templateRepository: TradeTemplateRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case. */
export interface CreateTradeTemplateInput {
  organizationId: string;
  code: string;
  title: string;
  fields?: readonly TemplateField[];
  active?: boolean;
}

/** خروجی use case. */
export interface CreateTradeTemplateOutput {
  template: TradeTemplate;
}

/** اجرای use case ثبت قالب معامله. */
export async function createTradeTemplateUseCase(
  deps: CreateTradeTemplateDeps,
  input: CreateTradeTemplateInput,
): Promise<CreateTradeTemplateOutput> {
  const existing = await deps.templateRepository.findByCode(input.organizationId, input.code);
  if (existing) {
    throw new DuplicateTemplateCodeError(input.code);
  }

  const template = createTradeTemplate({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    title: input.title,
    fields: input.fields ?? [],
    active: input.active ?? true,
    createdAt: deps.clock.now(),
  });

  await deps.templateRepository.create(template);
  return { template };
}
