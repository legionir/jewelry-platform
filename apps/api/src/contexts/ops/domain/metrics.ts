/**
 * Ops context — entity «متریک‌های سطح برنامه».
 *
 * متریک‌ها counter و gauge خالص (بدون histogram) هستند تا بدون وابستگی به
 * Prometheus client پیاده و در /ops/metrics قابل خواندن باشند.
 */

/** نمونه‌بردار (label set یک متریک). */
export interface MetricSample {
  /** نام متریک (dot-separated). */
  readonly name: string;
  /** لیبل‌های اختیاری. */
  readonly labels: Readonly<Record<string, string>>;
  /** مقدار فعلی. */
  readonly value: number;
}

/** snapshot متریک‌ها در یک لحظه. */
export interface MetricsSnapshot {
  readonly timestamp: string;
  readonly uptimeSeconds: number;
  readonly samples: readonly MetricSample[];
  /** تعداد کل sampleها. */
  readonly sampleCount: number;
}

/** رجیستری متریک در حافظه (متصل به request hook). */
export interface MetricsRegistry {
  increment(name: string, labels?: Record<string, string>, amount?: number): void;
  setGauge(name: string, value: number, labels?: Record<string, string>): void;
  observeDuration(name: string, durationMs: number, labels?: Record<string, string>): void;
  snapshot(): MetricsSnapshot;
}

/** تجمیع‌کننده ساده counter/gauge/duration در حافظه. */
export class InMemoryMetricsRegistry implements MetricsRegistry {
  private readonly counters = new Map<string, number>();
  private readonly gauges = new Map<string, number>();
  private readonly durations = new Map<
    string,
    { total: number; count: number; max: number }
  >();

  constructor(private readonly startedAtMs: Date = new Date()) {}

  private key(name: string, labels?: Record<string, string>): string {
    const labelPart =
      labels && Object.keys(labels).length > 0
        ? JSON.stringify(Object.entries(labels).sort(([a], [b]) => a.localeCompare(b)))
        : '';
    return `${name}|${labelPart}`;
  }

  increment(name: string, labels?: Record<string, string>, amount = 1): void {
    const key = this.key(name, labels);
    this.counters.set(key, (this.counters.get(key) ?? 0) + amount);
  }

  setGauge(name: string, value: number, labels?: Record<string, string>): void {
    this.gauges.set(this.key(name, labels), value);
  }

  observeDuration(name: string, durationMs: number, labels?: Record<string, string>): void {
    const key = this.key(name, labels);
    const current = this.durations.get(key) ?? { total: 0, count: 0, max: 0 };
    this.durations.set(key, {
      total: current.total + durationMs,
      count: current.count + 1,
      max: Math.max(current.max, durationMs),
    });
  }

  snapshot(): MetricsSnapshot {
    const samples: MetricSample[] = [];
    for (const [key, value] of this.counters) {
      const [name, labelPart] = splitKey(key);
      samples.push({ name, labels: parseLabels(labelPart), value });
    }
    for (const [key, value] of this.gauges) {
      const [name, labelPart] = splitKey(key);
      samples.push({ name, labels: parseLabels(labelPart), value });
    }
    for (const [key, value] of this.durations) {
      const [name, labelPart] = splitKey(key);
      const labels = parseLabels(labelPart);
      samples.push({ name: `${name}_sum`, labels, value: value.total });
      samples.push({ name: `${name}_count`, labels, value: value.count });
      samples.push({ name: `${name}_max`, labels, value: value.max });
    }
    return {
      timestamp: new Date().toISOString(),
      samples,
      sampleCount: samples.length,
      uptimeSeconds: Math.floor((Date.now() - this.startedAtMs.getTime()) / 1000),
    };
  }
}

function splitKey(key: string): [string, string] {
  const index = key.indexOf('|');
  return index === -1 ? [key, ''] : [key.slice(0, index), key.slice(index + 1)];
}

function parseLabels(labelPart: string): Record<string, string> {
  if (labelPart.length === 0) return {};
  try {
    return JSON.parse(labelPart) as Record<string, string>;
  } catch {
    return {};
  }
}
