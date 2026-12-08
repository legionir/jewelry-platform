/**
 * Consumer-discovery — علاقه‌مندی مصرف‌کننده (کلید ناشناس سمت کاربر).
 */
import { InvalidInquiryError } from './errors.js';

export const FAVORITE_KINDS = ['seller', 'listing'] as const;
export type FavoriteKind = (typeof FAVORITE_KINDS)[number];

export function isFavoriteKind(value: string): value is FavoriteKind {
  return (FAVORITE_KINDS as readonly string[]).includes(value);
}

export interface Favorite {
  readonly id: string;
  readonly consumerKey: string;
  readonly kind: FavoriteKind;
  readonly refId: string;
  readonly createdAt: Date;
}

export function createFavorite(input: {
  id: string; consumerKey: string; kind: string; refId: string; now: Date;
}): Favorite {
  if (!isFavoriteKind(input.kind)) {
    throw new InvalidInquiryError('نوع علاقه‌مندی نامعتبر است: ' + input.kind);
  }
  if (input.refId.trim().length === 0 || input.refId.length > 200) {
    throw new InvalidInquiryError('ارجاع علاقه‌مندی نامعتبر است.');
  }
  return {
    id: input.id, consumerKey: input.consumerKey, kind: input.kind,
    refId: input.refId.trim(), createdAt: input.now,
  };
}
