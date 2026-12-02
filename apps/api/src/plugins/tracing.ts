import type { FastifyInstance } from 'fastify';

/**
 * Interface آماده برای OpenTelemetry. در این گام no-op است (بدون وابستگی سنگین).
 */
export interface SpanContext {
  readonly traceId: string;
  readonly spanId: string;
  readonly name: string;
}

export interface TracingAdapter {
  startSpan(name: string, attributes?: Record<string, string | number | boolean>): SpanContext;
  endSpan(span: SpanContext): void;
}

export const noopTracingAdapter: TracingAdapter = {
  startSpan: (name) => ({ traceId: 'noop', spanId: 'noop', name }),
  endSpan: () => {
    /* intentionally empty */
  },
};

let activeAdapter: TracingAdapter = noopTracingAdapter;

export function setTracingAdapter(adapter: TracingAdapter): void {
  activeAdapter = adapter;
}

export function getTracingAdapter(): TracingAdapter {
  return activeAdapter;
}

export function registerTracing(app: FastifyInstance): void {
  app.addHook('onRequest', async (request) => {
    const span = activeAdapter.startSpan(`${request.method} ${request.url}`, {
      'http.method': request.method,
      'http.url': request.url,
    });
    request.log.debug({ traceId: span.traceId }, 'span started (noop)');
  });
}
