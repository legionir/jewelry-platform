/**
 * Production — use case «دریافت یک پروفایل استادکار/پیمانکار».
 */

import type { KarigarProfile } from '../domain/karigar.js';
import { KarigarNotFoundError } from '../domain/errors.js';
import type { KarigarRepository } from './ports.js';

/** وابستگی‌های use case دریافت پروفایل. */
export interface GetKarigarDeps {
  karigarRepository: KarigarRepository;
}

/** ورودی use case دریافت پروفایل. */
export interface GetKarigarInput {
  organizationId: string;
  karigarId: string;
}

/** دریافت پروفایل یا خطای not found. */
export async function getKarigar(
  deps: GetKarigarDeps,
  input: GetKarigarInput,
): Promise<KarigarProfile> {
  const profile = await deps.karigarRepository.findById(input.organizationId, input.karigarId);
  if (profile === null) {
    throw new KarigarNotFoundError(input.karigarId);
  }
  return profile;
}
