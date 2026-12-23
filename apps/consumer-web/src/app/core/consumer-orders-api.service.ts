import { inject, Injectable } from '@angular/core';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';
import { ConsumerOrdersHttpClient } from './consumer-orders-http-client';
import type { ConsumerOrder } from './consumer-orders-http-client';

export type { ConsumerOrder, ConsumerOrderItem } from './consumer-orders-http-client';

@Injectable({ providedIn: 'root' })
export class ConsumerOrdersApiService {
  private readonly auth = inject(AuthService);
  private readonly client = new ConsumerOrdersHttpClient(environment.apiBaseUrl, () => this.auth.authHeaders());

  list(): Promise<ConsumerOrder[]> {
    return this.client.list();
  }

  pay(orderId: string, paymentRef: string): Promise<ConsumerOrder> {
    return this.client.pay(orderId, paymentRef);
  }
}
