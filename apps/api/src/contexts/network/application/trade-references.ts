/**
 * Network context — use caseهای ارجاع تجاری (تطبیق سند دو طرف).
 */

import {
  isTradeReferenceVisibleTo,
  recordTradeReference,
  transitionTradeReference,
  TradeReferenceNotFoundError,
  type TradeReference,
  type TradeReferenceStatus,
} from '../domain/trade-reference.js';
import type { Clock, IdGenerator } from './ports.js';

/** repository ارجاع‌های تجاری. */
export interface TradeReferenceRepository {
  create(reference: TradeReference): Promise<TradeReference>;
  findById(id: string): Promise<TradeReference | null>;
  /** فقط ارجاع‌هایی که سازمان جاری طرف آن‌هاست. */
  listForOrganization(organizationId: string): Promise<TradeReference[]>;
  update(reference: TradeReference): Promise<TradeReference>;
}

/** وابستگی‌های use caseهای ارجاع تجاری. */
export interface TradeReferenceDeps {
  tradeReferenceRepository: TradeReferenceRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی ثبت ارجاع. */
export interface RecordTradeReferenceUseCaseInput {
  organizationId: string;
  sellerOrganizationId: string;
  buyerOrganizationId: string;
  sourceDocumentType: string;
  sourceDocumentId: string;
  counterDocumentRef?: string | null | undefined;
  correlationId: string;
}

/** ثبت ارجاع تجاری جدید. */
export async function recordTradeReferenceUseCase(
  deps: TradeReferenceDeps,
  input: RecordTradeReferenceUseCaseInput,
): Promise<TradeReference> {
  return deps.tradeReferenceRepository.create(
    recordTradeReference({
      id: deps.idGenerator.generate(),
      organizationId: input.organizationId,
      sellerOrganizationId: input.sellerOrganizationId,
      buyerOrganizationId: input.buyerOrganizationId,
      sourceDocumentType: input.sourceDocumentType,
      sourceDocumentId: input.sourceDocumentId,
      ...(input.counterDocumentRef !== undefined && input.counterDocumentRef !== null
        ? { counterDocumentRef: input.counterDocumentRef }
        : {}),
      correlationId: input.correlationId,
      createdAt: deps.clock.now(),
    }),
  );
}

/** فهرست ارجاع‌های سازمان جاری. */
export async function listTradeReferencesUseCase(
  deps: TradeReferenceDeps,
  input: { organizationId: string },
): Promise<TradeReference[]> {
  return deps.tradeReferenceRepository.listForOrganization(input.organizationId);
}

/** گذار وضعیت ارجاع (فقط طرف معامله). */
export async function transitionTradeReferenceUseCase(
  deps: TradeReferenceDeps,
  input: { id: string; organizationId: string; status: TradeReferenceStatus },
): Promise<TradeReference> {
  const existing = await deps.tradeReferenceRepository.findById(input.id);
  if (existing === null || !isTradeReferenceVisibleTo(existing, input.organizationId)) {
    throw new TradeReferenceNotFoundError(input.id);
  }
  return deps.tradeReferenceRepository.update(
    transitionTradeReference(existing, input.status, deps.clock.now()),
  );
}
