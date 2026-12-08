/**
 * Documents — template + versioned schema with effective dating.
 * Files pin templateId+version, so later template changes never
 * rewrite existing files.
 */
import { InvalidTemplateError } from './errors.js';

export interface DocumentTemplate {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

export interface TemplateVersion {
  readonly id: string;
  readonly organizationId: string;
  readonly templateId: string;
  readonly version: number;
  readonly schema: string;
  readonly effectiveFrom: Date;
  readonly effectiveTo: Date | null;
  readonly createdAt: Date;
}

export function createDocumentTemplate(input: {
  id: string; organizationId: string; code: string; name: string; now: Date;
}): DocumentTemplate {
  if (input.code.trim().length === 0 || input.name.trim().length === 0) {
    throw new InvalidTemplateError('کد و نام قالب سند الزامی است.');
  }
  return {
    id: input.id, organizationId: input.organizationId,
    code: input.code, name: input.name, isActive: true, createdAt: input.now,
  };
}

export function createTemplateVersion(input: {
  id: string; organizationId: string; templateId: string; version: number;
  schema: string; effectiveFrom: Date; effectiveTo: Date | null; now: Date;
}): TemplateVersion {
  if (input.version < 1) {
    throw new InvalidTemplateError('شماره نسخه باید حداقل ۱ باشد.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.schema);
  } catch {
    throw new InvalidTemplateError('اسکیمای نسخه باید JSON معتبر باشد.');
  }
  if (parsed === null || typeof parsed !== 'object') {
    throw new InvalidTemplateError('اسکیما باید یک آبجکت JSON باشد.');
  }
  if (input.effectiveTo !== null && input.effectiveTo <= input.effectiveFrom) {
    throw new InvalidTemplateError('پایان اثر باید بعد از شروع اثر باشد.');
  }
  return {
    id: input.id, organizationId: input.organizationId, templateId: input.templateId,
    version: input.version, schema: input.schema,
    effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo, createdAt: input.now,
  };
}
