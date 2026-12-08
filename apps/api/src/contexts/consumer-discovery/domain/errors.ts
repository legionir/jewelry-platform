/**
 * Consumer-discovery context — domain errors.
 */
import { DomainError } from '../../../plugins/error-handler.js';

export class DiscoveryError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'DiscoveryError';
  }
}

export class SellerNotFoundError extends DiscoveryError {
  constructor(orgId: string) {
    super('SELLER_NOT_FOUND', 'فروشنده یافت نشد: ' + orgId, 404);
  }
}

export class InvalidSellerProfileError extends DiscoveryError {
  constructor(message: string) {
    super('INVALID_SELLER_PROFILE', message, 422);
  }
}

export class InquiryNotFoundError extends DiscoveryError {
  constructor(id: string) {
    super('INQUIRY_NOT_FOUND', 'استعلام یافت نشد: ' + id, 404);
  }
}

export class InvalidInquiryError extends DiscoveryError {
  constructor(message: string) {
    super('INVALID_INQUIRY', message, 422);
  }
}

export class InquiryStateError extends DiscoveryError {
  constructor(message: string) {
    super('INQUIRY_STATE', message, 409);
  }
}

export class DuplicateFavoriteError extends DiscoveryError {
  constructor() {
    super('DUPLICATE_FAVORITE', 'این مورد قبلا به علاقه‌مندی‌ها اضافه شده است.', 409);
  }
}

export class FavoriteNotFoundError extends DiscoveryError {
  constructor() {
    super('FAVORITE_NOT_FOUND', 'علاقه‌مندی یافت نشد.', 404);
  }
}

export class InvalidModerationError extends DiscoveryError {
  constructor(message: string) {
    super('INVALID_MODERATION', message, 422);
  }
}

export class ModerationNotFoundError extends DiscoveryError {
  constructor(id: string) {
    super('MODERATION_NOT_FOUND', 'گزارش یافت نشد: ' + id, 404);
  }
}
