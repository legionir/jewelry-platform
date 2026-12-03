/**
 * Base domain types shared across bounded contexts.
 */

/** RFC 4122 UUID string. */
export type UUID = string;

/** ISO-8601 timestamp string (UTC). */
export type Timestamp = string;

/** A single page of results plus pagination metadata. */
export interface Paginated<T> {
  items: readonly T[];
  total: number;
  limit: number;
  offset: number;
}

/** Explicit success/failure result instead of thrown exceptions. */
export type Result<T, E = DomainErrorLike> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

/** Structural minimum an error must satisfy to be used in `Result`. */
export interface DomainErrorLike {
  readonly code: string;
  readonly message: string;
}

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });

export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
