/**
 * Financial Accounting context — نقطهٔ ورود عمومی.
 */

export type { Account, AccountType, CreateAccountInput } from './domain/chart-of-accounts.js';
export type { JournalEntry, JournalLine, JournalStatus, CreateJournalEntryInput } from './domain/journal-entry.js';
export type { PartyLedgerEntry } from './domain/party-subledger.js';
export type { Receipt, Payment, ChequeStatus, PaymentMethod } from './domain/receipt-payment.js';
export type { FinancialError, AccountNotFoundError, UnbalancedJournalError, JournalEntryNotFoundError, AlreadyPostedError, AlreadyReversedError, InvalidAccountTypeError, ChequeNotFoundError, ChequeStatusError } from './domain/errors.js';
export { createAccount, createDefaultAccounts } from './domain/chart-of-accounts.js';
export { createJournalEntry, postJournalEntry, createReversal, computeJournalTotals, isBalanced, netEffectOnAccount } from './domain/journal-entry.js';
export { computePartyBalance, createPartyLedgerEntry } from './domain/party-subledger.js';
export { createReceipt, createPayment, updateChequeStatus } from './domain/receipt-payment.js';
export { parseAmountRial, formatAmountRial, sumAmountRial, isPositiveAmountRial } from './domain/amount.js';
export type { AccountRepository, JournalEntryRepository, PartyLedgerRepository, ReceiptRepository, PaymentRepository, IdGenerator, Clock } from './application/ports.js';
export { createAccountUseCase } from './application/create-account.js';
export { listAccounts } from './application/list-accounts.js';
export { createJournalEntryUseCase, getJournalEntry } from './application/create-journal-entry.js';
export { postJournalEntryUseCase } from './application/post-journal-entry.js';
export { reverseJournalEntry } from './application/reverse-journal-entry.js';
export { listJournalEntries } from './application/list-journal-entries.js';
export { getPartyBalance } from './application/get-party-balance.js';
export { listPartyLedger } from './application/list-party-ledger.js';
export { createReceiptUseCase } from './application/create-receipt.js';
export { createPaymentUseCase } from './application/create-payment.js';
export { updateChequeStatusUseCase } from './application/update-cheque-status.js';
export { registerFinancialRoutes } from './presentation/financial.routes.js';
export type { FinancialRoutesDeps } from './presentation/financial.routes.js';
