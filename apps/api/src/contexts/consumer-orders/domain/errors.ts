/** خطاهای دامنهٔ سفارش مصرف‌کننده. */
export class OrderError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number = 422,
  ) {
    super(message);
    this.name = 'OrderError';
  }
}
