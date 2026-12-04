/**
 * Inventory context — API عمومی context.
 *
 * سایر بخش‌های برنامه فقط از این فایل import می‌کنند (قاعده مرز context‌ها).
 */

export * from './domain/index.js';
export {
  createWarehouseUseCase,
  listWarehouses,
  createLocationUseCase,
  createLotUseCase,
  getLot,
  reserveStock,
  releaseReservationUseCase,
  consumeReservationUseCase,
  postStockMovement,
  reverseStockMovement,
  transferStock,
  listStockMovements,
  getStockLevel,
} from './application/index.js';
export type {
  CreateWarehouseDeps,
  CreateWarehouseUseCaseInput,
  ListWarehousesDeps,
  CreateLocationDeps,
  CreateLocationInput,
  CreateLotDeps,
  CreateLotInput,
  GetLotDeps,
  ReserveStockDeps,
  ReserveStockInput,
  ReleaseReservationDeps,
  ConsumeReservationDeps,
  ConsumeReservationInput,
  ConsumeReservationResult,
  PostStockMovementDeps,
  PostStockMovementInput,
  ReverseStockMovementDeps,
  TransferStockDeps,
  TransferStockInput,
  ListStockMovementsDeps,
  StockLevelDeps,
  StockLevelInput,
  StockLevel,
} from './application/index.js';
export * from './infrastructure/index.js';
export * from './presentation/index.js';
