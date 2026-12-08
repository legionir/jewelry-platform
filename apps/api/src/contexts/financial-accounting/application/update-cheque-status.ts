/**
 * Financial Accounting context — use case «تغییر وضعیت چک».
 *
 * فقط گذار pending → cleared | bounced مجاز است؛ هر گذار دیگر خطا می‌دهد.
 */

import { updateChequeStatus } from '../domain/receipt-payment.js';
import type { ChequeStatus } from '../domain/receipt-payment.js';
import { ChequeNotFoundError } from '../domain/errors.js';
import type { PaymentRepository, ReceiptRepository } from './ports.js';

/** وابستگی‌های use case تغییر وضعیت چک. */
export interface UpdateChequeStatusDeps {
  receiptRepository: ReceiptRepository;
  paymentRepository: PaymentRepository;
}

/** ورودی use case تغییر وضعیت چک. */
export interface UpdateChequeStatusInput {
  organizationId: string;
  chequeId: string;
  status: 'cleared' | 'bounced';
}

/** تغییر وضعیت چک روی رسید یا پرداخت مرتبط. */
export async function updateChequeStatusUseCase(
  deps: UpdateChequeStatusDeps,
  input: UpdateChequeStatusInput,
): Promise<{ id: string; chequeStatus: ChequeStatus }> {
  const receipt = await deps.receiptRepository.findById(input.organizationId, input.chequeId);
  if (receipt !== null) {
    const next = updateChequeStatus(receipt.chequeStatus, input.status, input.chequeId);
    await deps.receiptRepository.updateChequeStatus(receipt.id, next);
    return { id: receipt.id, chequeStatus: next };
  }
  const payment = await deps.paymentRepository.findById(input.organizationId, input.chequeId);
  if (payment !== null) {
    const next = updateChequeStatus(payment.chequeStatus, input.status, input.chequeId);
    await deps.paymentRepository.updateChequeStatus(payment.id, next);
    return { id: payment.id, chequeStatus: next };
  }
  throw new ChequeNotFoundError(input.chequeId);
}