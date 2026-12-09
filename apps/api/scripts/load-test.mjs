/**
 * Load test ساده بدون وابستگی جدید — Node.js خالص.
 *
 * N درخواست همزمان به endpointهای هدف می‌فرستد و p50/p95/p99 latency و
 * error rate را گزارش می‌کند.
 *
 * استفاده:
 *   node scripts/load-test.mjs --url http://localhost:3000/catalog/public \
 *     --requests 200 --concurrency 20
 */

const args = process.argv.slice(2);

function argValue(name, fallback) {
  const index = args.indexOf(name);
  if (index === -1 || index + 1 >= args.length) return fallback;
  return args[index + 1];
}

const url = argValue('--url', 'http://localhost:3000/ops/health');
const totalRequests = Number(argValue('--requests', '200'));
const concurrency = Number(argValue('--concurrency', '20'));
const timeoutMs = Number(argValue('--timeout', '10000'));

if (!Number.isFinite(totalRequests) || totalRequests < 1) {
  console.error('--requests باید عددی بزرگ‌تر از صفر باشد.');
  process.exit(2);
}
if (!Number.isFinite(concurrency) || concurrency < 1) {
  console.error('--concurrency باید عددی بزرگ‌تر از صفر باشد.');
  process.exit(2);
}

/** یک درخواست HTTP و برگرداندن {status, durationMs, error}. */
function requestOnce(target) {
  const started = performance.now();
  return new Promise((resolve) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
    fetch(target, { signal: controller.signal })
      .then((response) => {
        return response
          .text()
          .catch(() => '')
          .then((body) => {
            clearTimeout(timer);
            resolve({
              status: response.status,
              durationMs: performance.now() - started,
              error: null,
              bodyLength: body.length,
            });
          });
      })
      .catch((error) => {
        clearTimeout(timer);
        resolve({
          status: 0,
          durationMs: performance.now() - started,
          error: error?.message ?? String(error),
          bodyLength: 0,
        });
      });
  });
}

/** محاسبه صدک از آرایه مرتب‌شده (interpolation ساده). */
function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

async function main() {
  console.log(
    `load test: url=${url} requests=${totalRequests} concurrency=${concurrency} timeout=${timeoutMs}ms`,
  );

  const latencies = [];
  const statusCounts = new Map();
  const errors = new Map();
  let completed = 0;
  let nextId = 0;

  async function worker() {
    for (;;) {
      const id = nextId;
      if (id >= totalRequests) return;
      nextId += 1;
      const result = await requestOnce(url);
      latencies.push(result.durationMs);
      const key = result.error === null ? String(result.status) : `error:${result.error}`;
      statusCounts.set(key, (statusCounts.get(key) ?? 0) + 1);
      if (result.error !== null) {
        errors.set(result.error, (errors.get(result.error) ?? 0) + 1);
      }
      completed += 1;
      if (completed % Math.max(1, Math.floor(totalRequests / 10)) === 0) {
        console.log(`  progress: ${completed}/${totalRequests}`);
      }
    }
  }

  const startedAt = performance.now();
  const workers = [];
  for (let i = 0; i < Math.min(concurrency, totalRequests); i += 1) {
    workers.push(worker());
  }
  await Promise.all(workers);
  const wallMs = performance.now() - startedAt;

  latencies.sort((a, b) => a - b);
  const errorCount = [...statusCounts.entries()]
    .filter(([key]) => key.startsWith('error:') || key === '429' || key.startsWith('5'))
    .reduce((sum, [, count]) => sum + count, 0);
  const successCount = latencies.length - errorCount;

  const report = {
    url,
    total_requests: latencies.length,
    concurrency,
    wall_ms: Math.round(wallMs),
    requests_per_second: Number((latencies.length / (wallMs / 1000)).toFixed(2)),
    error_count: errorCount,
    success_count: successCount,
    error_rate: Number((errorCount / latencies.length).toFixed(4)),
    latency_ms: {
      min: Math.round(latencies[0] ?? 0),
      p50: Math.round(percentile(latencies, 50)),
      p95: Math.round(percentile(latencies, 95)),
      p99: Math.round(percentile(latencies, 99)),
      max: Math.round(latencies[latencies.length - 1] ?? 0),
    },
    status_counts: Object.fromEntries(statusCounts),
    errors: Object.fromEntries(errors),
  };

  console.log(JSON.stringify(report, null, 2));

  // معیار قبولی: error rate زیر 5٪ و p99 زیر 2 ثانیه
  const passed = report.error_rate < 0.05 && report.latency_ms.p99 < 2000;
  console.log(passed ? 'RESULT: PASS' : 'RESULT: FAIL');
  process.exit(passed ? 0 : 1);
}

main().catch((error) => {
  console.error('load test failed:', error);
  process.exit(1);
});
