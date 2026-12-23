export interface ConsumerOrderItem {
  skuId: string | null;
  name: string;
  unitPriceRial: string;
  quantity: number;
  lineTotalRial: string;
}

export interface ConsumerOrder {
  id: string;
  number: string;
  status: 'pending_payment' | 'paid' | 'fulfilled' | 'cancelled';
  items: ConsumerOrderItem[];
  totalRial: string;
  paymentMethod: 'gateway' | 'wallet' | null;
  paymentRef: string | null;
  paidAt: string | null;
  createdAt: string;
}

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** Small, testable HTTP client for the authenticated consumer-orders API. */
export class ConsumerOrdersHttpClient {
  constructor(
    private readonly baseUrl: string,
    private readonly headers: () => Record<string, string>,
    private readonly fetcher: FetchLike = globalThis.fetch.bind(globalThis),
  ) {}

  async list(): Promise<ConsumerOrder[]> {
    const response = await this.fetcher(`${this.baseUrl}/consumer-orders`, { headers: this.headers() });
    if (!response.ok) throw new Error(await responseError(response));
    const body = (await response.json()) as { data: ConsumerOrder[] };
    return body.data;
  }

  async pay(orderId: string, paymentRef: string): Promise<ConsumerOrder> {
    const response = await this.fetcher(`${this.baseUrl}/consumer-orders/${encodeURIComponent(orderId)}/pay`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ method: 'gateway', paymentRef }),
    });
    if (!response.ok) throw new Error(await responseError(response));
    const body = (await response.json()) as { data: { order: ConsumerOrder; replayed: boolean } };
    return body.data.order;
  }
}

async function responseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body.error?.message ?? `درخواست ناموفق بود (${response.status}).`;
  } catch {
    return `درخواست ناموفق بود (${response.status}).`;
  }
}
