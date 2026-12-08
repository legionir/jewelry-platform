/**
 * Production context — تختهٔ برنامه‌ریزی و ظرفیت (Planning/Capacity board).
 *
 * تختهٔ برنامه‌ریزی یک نمای محاسباتی (نه موجودیت ذخیره‌شده) است: دستورهای
 * تولید باز را بر اساس تاریخ درخواست و اولویت مرتب می‌کند و بار کاری هر
 * مرکز کار را بر اساس routing snapshot و تعداد سفارش محاسبه می‌کند.
 *
 * اگر دادهٔ ظرفیت مرکز کار موجود نباشد، فقط بار کاری (load) گزارش می‌شود و
 * ظرفیت/بهره‌وری خالی می‌ماند؛ تخته هرگز عدد ساختگی تولید نمی‌کند.
 */

import { PRIORITY_WEIGHT, type ProductionOrder, type ProductionPriority } from './production-order.js';
import type { Routing } from './routing.js';

/** یک ردیف تختهٔ برنامه‌ریزی. */
export interface PlanningBoardRow {
  readonly productionOrderId: string;
  readonly code: string;
  readonly productId: string;
  readonly status: string;
  readonly priority: ProductionPriority;
  readonly requestedDate: Date;
  readonly promisedDate: Date | null;
  /** تعداد روز تا تاریخ درخواست نسبت به «امروز» (منفی = عقب‌افتاده). */
  readonly daysUntilRequested: number;
  /** آیا تاریخ درخواست گذشته است؟ */
  readonly overdue: boolean;
}

/** بار کاری یک مرکز کار. */
export interface WorkCenterLoad {
  readonly workCenterId: string;
  /** مجموع زمان استاندارد (دقیقه) برای سفارش‌های باز. */
  readonly loadMinutes: string;
  /** مجموع زمان آماده‌سازی (دقیقه) برای سفارش‌های باز. */
  readonly setupMinutes: string;
  /** تعداد سفارش‌هایی که از این مرکز کار عبور می‌کنند. */
  readonly orderCount: number;
  /** ظرفیت روزانهٔ اعلام‌شده (دقیقه) — null یعنی دادهٔ ظرفیت موجود نیست. */
  readonly dailyCapacityMinutes: string | null;
  /** روزهای لازم برای تخلیهٔ بار — فقط وقتی ظرفیت معلوم است. */
  readonly requiredDays: string | null;
}

/** خروجی تختهٔ برنامه‌ریزی. */
export interface PlanningBoard {
  readonly organizationId: string;
  readonly generatedAt: Date;
  readonly rows: readonly PlanningBoardRow[];
  readonly workCenterLoads: readonly WorkCenterLoad[];
  /** سفارش‌هایی که routing snapshot ندارند و در محاسبهٔ ظرفیت لحاظ نشدند. */
  readonly ordersWithoutRouting: readonly string[];
}

/** وضعیت‌هایی که در تختهٔ برنامه‌ریزی «باز» محسوب می‌شوند. */
const OPEN_STATUSES: readonly string[] = ['draft', 'released', 'in_progress'];

/** آیا سفارش در تختهٔ برنامه‌ریزی نمایش داده می‌شود؟ */
export function isOpenForPlanning(order: ProductionOrder): boolean {
  return OPEN_STATUSES.includes(order.status);
}

const MS_PER_DAY = 86_400_000;

/** تعداد روز کامل بین دو تاریخ (بر مبنای UTC). */
export function daysBetween(from: Date, to: Date): number {
  const fromDay = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const toDay = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((toDay - fromDay) / MS_PER_DAY);
}

/** مرتب‌سازی سفارش‌های باز: تاریخ درخواست، سپس اولویت نزولی، سپس کد. */
export function compareForPlanning(a: ProductionOrder, b: ProductionOrder): number {
  const byDate = a.requestedDate.getTime() - b.requestedDate.getTime();
  if (byDate !== 0) {
    return byDate;
  }
  const byPriority = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  if (byPriority !== 0) {
    return byPriority;
  }
  return a.code.localeCompare(b.code);
}

/** تبدیل رشتهٔ اعشاری دقیقه به bigint مقیاس ۱e6. */
function toScaled(value: string): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole ?? '0') * 1_000_000n + BigInt(`${fraction}000000`.slice(0, 6));
}

/** تبدیل bigint مقیاس ۱e6 به رشتهٔ اعشاری نرمال‌شده. */
function fromScaled(scaled: bigint): string {
  const whole = scaled / 1_000_000n;
  const fraction = (scaled % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction.length === 0 ? `${whole}` : `${whole}.${fraction}`;
}

/** ورودی ساخت تختهٔ برنامه‌ریزی. */
export interface BuildPlanningBoardInput {
  readonly organizationId: string;
  readonly generatedAt: Date;
  readonly orders: readonly ProductionOrder[];
  /** نسخه‌های routing قابل جست‌وجو بر اساس id (snapshot سفارش). */
  readonly routings: readonly Routing[];
  /** ظرفیت روزانهٔ اختیاری هر مرکز کار (دقیقه). */
  readonly workCenterCapacities?: Readonly<Record<string, string>>;
}

/** ساخت تختهٔ برنامه‌ریزی و بار کاری مراکز کار. */
export function buildPlanningBoard(input: BuildPlanningBoardInput): PlanningBoard {
  const openOrders = input.orders
    .filter((order) => order.organizationId === input.organizationId && isOpenForPlanning(order))
    .sort(compareForPlanning);

  const rows: PlanningBoardRow[] = openOrders.map((order) => {
    const daysUntilRequested = daysBetween(input.generatedAt, order.requestedDate);
    return {
      productionOrderId: order.id,
      code: order.code,
      productId: order.productId,
      status: order.status,
      priority: order.priority,
      requestedDate: order.requestedDate,
      promisedDate: order.promisedDate,
      daysUntilRequested,
      overdue: daysUntilRequested < 0,
    };
  });

  const routingById = new Map(input.routings.map((routing) => [routing.id, routing]));
  const capacities = input.workCenterCapacities ?? {};

  interface Accumulator {
    load: bigint;
    setup: bigint;
    orders: Set<string>;
  }
  const accumulators = new Map<string, Accumulator>();
  const ordersWithoutRouting: string[] = [];

  for (const order of openOrders) {
    const routing = order.routingVersionId === null ? undefined : routingById.get(order.routingVersionId);
    if (routing === undefined) {
      ordersWithoutRouting.push(order.id);
      continue;
    }
    const quantity = Number.parseInt(order.quantity.split('.')[0] ?? '0', 10);
    const units = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
    for (const operation of routing.operations) {
      const current = accumulators.get(operation.workCenterId) ?? {
        load: 0n,
        setup: 0n,
        orders: new Set<string>(),
      };
      current.load += toScaled(operation.standardMinutes) * BigInt(units);
      current.setup += toScaled(operation.setupMinutes);
      current.orders.add(order.id);
      accumulators.set(operation.workCenterId, current);
    }
  }

  const workCenterLoads: WorkCenterLoad[] = [...accumulators.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([workCenterId, accumulator]) => {
      const capacity = capacities[workCenterId];
      const capacityScaled = capacity === undefined ? null : toScaled(capacity);
      const requiredDays =
        capacityScaled === null || capacityScaled <= 0n
          ? null
          : fromScaled((accumulator.load + accumulator.setup + capacityScaled - 1n) / capacityScaled);
      return {
        workCenterId,
        loadMinutes: fromScaled(accumulator.load),
        setupMinutes: fromScaled(accumulator.setup),
        orderCount: accumulator.orders.size,
        dailyCapacityMinutes: capacity ?? null,
        requiredDays,
      };
    });

  return {
    organizationId: input.organizationId,
    generatedAt: input.generatedAt,
    rows,
    workCenterLoads,
    ordersWithoutRouting,
  };
}
