/**
 * Pricing — money utils (مقیاس 1e6، بدون float).
 */
import { InvalidMoneyError } from './errors.js';
const P = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;
export const MONEY_SCALE = 1_000_000n;
export function parseScaledMoney(v: string, f: string): bigint {
  if (typeof v !== 'string' || !P.test(v)) throw new InvalidMoneyError(f, String(v));
  const [w, fr = ''] = v.split('.');
  return BigInt(w ?? '0') * MONEY_SCALE + BigInt(`${fr}000000`.slice(0, 6));
}
export function formatScaledMoney(s: bigint): string {
  const w = s / MONEY_SCALE;
  const f = (s % MONEY_SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  return f.length === 0 ? w.toString() : `${w}.${f}`;
}
export function assertPositiveMoney(v: string, f: string): string {
  const s = parseScaledMoney(v, f);
  if (s <= 0n) throw new InvalidMoneyError(f, String(v));
  return formatScaledMoney(s);
}
