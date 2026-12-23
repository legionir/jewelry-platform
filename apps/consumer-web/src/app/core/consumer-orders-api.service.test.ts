import { ConsumerOrdersHttpClient } from './consumer-orders-http-client.js';
import type { FetchLike } from './consumer-orders-http-client.js';

declare const describe: (name: string, callback: () => void) => void;
declare const it: (name: string, callback: () => void | Promise<void>) => void;

const order = {
  id: 'order-1', number: 'CO-1', status: 'paid' as const, items: [], totalRial: '1500',
  paymentMethod: 'gateway' as const, paymentRef: 'track-1', paidAt: '2026-01-01T00:00:00Z', createdAt: '2026-01-01T00:00:00Z',
};

function assertEqual(actual: unknown, expected: unknown, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(message);
}

describe('ConsumerOrdersHttpClient', () => {
  it('lists authenticated consumer orders', async () => {
    const calls: { input: RequestInfo | URL; init?: RequestInit }[] = [];
    const fetcher: FetchLike = async (input, init) => {
      calls.push({ input, ...(init === undefined ? {} : { init }) });
      return new Response(JSON.stringify({ data: [order] }), { status: 200 });
    };
    const client = new ConsumerOrdersHttpClient('https://api.example', () => ({ Authorization: 'Bearer token', 'x-organization-id': 'org-1' }), fetcher);

    assertEqual(await client.list(), [order], 'list should return the API data');
    assertEqual(calls, [{ input: 'https://api.example/consumer-orders', init: { headers: { Authorization: 'Bearer token', 'x-organization-id': 'org-1' } } }], 'list should send auth headers');
  });

  it('posts gateway payment reference to the selected order endpoint', async () => {
    const calls: { input: RequestInfo | URL; init?: RequestInit }[] = [];
    const fetcher: FetchLike = async (input, init) => {
      calls.push({ input, ...(init === undefined ? {} : { init }) });
      return new Response(JSON.stringify({ data: { order, replayed: false } }), { status: 200 });
    };
    const client = new ConsumerOrdersHttpClient('https://api.example', () => ({ Authorization: 'Bearer token' }), fetcher);

    assertEqual(await client.pay('order /1', 'track-1'), order, 'pay should return the updated order');
    assertEqual(calls, [{
      input: 'https://api.example/consumer-orders/order%20%2F1/pay',
      init: { method: 'POST', headers: { Authorization: 'Bearer token' }, body: JSON.stringify({ method: 'gateway', paymentRef: 'track-1' }) },
    }], 'pay should send the reference to the selected order');
  });

  it('surfaces machine API errors', async () => {
    const fetcher: FetchLike = async () => new Response(JSON.stringify({ error: { message: 'سفارش پرداخت‌پذیر نیست.' } }), { status: 409 });
    const client = new ConsumerOrdersHttpClient('https://api.example', () => ({}), fetcher);
    let message = '';
    try { await client.pay('order-1', 'track-1'); }
    catch (error) { message = error instanceof Error ? error.message : ''; }
    assertEqual(message, 'سفارش پرداخت‌پذیر نیست.', 'pay should surface the API error');
  });
});
