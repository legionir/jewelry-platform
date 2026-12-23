import type { Clock, IdGenerator, ProductionOrderRepository } from './ports.js';
import type { ProductionCostSnapshot, CostingInputLine, CostingMethod } from '../domain/costing.js';
import { createProductionCostSnapshot } from '../domain/costing.js';
import { ProductionOrderNotFoundError } from '../domain/errors.js';

export interface ProductionCostRepository {
  append(snapshot: ProductionCostSnapshot): Promise<ProductionCostSnapshot>;
  listByOrder(organizationId: string, productionOrderId: string): Promise<ProductionCostSnapshot[]>;
}

export interface CostProductionOrderDeps {
  productionOrderRepository: ProductionOrderRepository;
  productionCostRepository: ProductionCostRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

export async function costProductionOrderUseCase(
  deps: CostProductionOrderDeps,
  input: {
    organizationId: string;
    productionOrderId: string;
    method: CostingMethod;
    lines: readonly CostingInputLine[];
    actorId: string;
  },
): Promise<ProductionCostSnapshot> {
  const order = await deps.productionOrderRepository.findById(input.organizationId, input.productionOrderId);
  if (!order) throw new ProductionOrderNotFoundError(input.productionOrderId);
  const snapshot = createProductionCostSnapshot({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    productionOrderId: input.productionOrderId, method: input.method, lines: input.lines,
    actorId: input.actorId, createdAt: deps.clock.now(),
  });
  return deps.productionCostRepository.append(snapshot);
}
