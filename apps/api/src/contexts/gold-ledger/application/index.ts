/**
 * Gold Ledger context — barrel لایه application.
 */

export type {
  MetalAccountRepository,
  MetalMovementRepository,
  Clock,
  IdGenerator,
} from './ports.js';
export { systemClock, uuidGenerator } from './ports.js';
export {
  createMetalAccountUseCase,
  type CreateMetalAccountDeps,
  type CreateMetalAccountInput,
} from './create-metal-account.js';
export {
  listMetalAccounts,
  type ListMetalAccountsDeps,
  type ListMetalAccountsInput,
} from './list-metal-accounts.js';
export {
  getMetalAccount,
  type GetMetalAccountDeps,
  type GetMetalAccountInput,
  type MetalAccountWithBalance,
} from './get-metal-account.js';
export {
  postMovement,
  type PostMovementDeps,
  type PostMovementInput,
} from './post-movement.js';
export {
  reverseMovement,
  type ReverseMovementDeps,
  type ReverseMovementInput,
} from './reverse-movement.js';
export {
  listMovements,
  type ListMovementsDeps,
  type ListMovementsInput,
} from './list-movements.js';
export {
  getBalance,
  type GetBalanceDeps,
  type GetBalanceInput,
  type MetalBalanceResult,
} from './get-balance.js';
