import { Injectable, signal } from '@angular/core';

const CONSUMER_KEY_STORAGE = 'jip.consumerKey';
const CONSUMER_ORG_STORAGE = 'jip.consumerOrgId';

function readStored(key: string, fallback: string): string {
  try {
    const value = globalThis.localStorage?.getItem(key);
    if (value !== null) {
      if (value !== undefined) {
        if (value.length >= 4) {
          return value;
        }
      }
    }
  } catch {
    // localStorage در دسترس نیست
  }
  return fallback;
}

function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // localStorage در دسترس نیست
  }
}

function makeGuestKey(): string {
  const rand = Math.random().toString(36).slice(2);
  const stamp = Date.now().toString(36);
  return 'guest-' + rand + stamp;
}

/**
 * نشست مصرف‌کننده: کلید ناشناس (هدر x-consumer-key) برای استعلام و
 * علاقه‌مندی، و شناسه سازمان فروشنده (هدر x-organization-id) برای صندوق
 * استعلام‌ها. هر دو در localStorage ماندگار می‌شوند.
 */
@Injectable({ providedIn: 'root' })
export class ConsumerSessionService {
  readonly consumerKey = signal<string>(readStored(CONSUMER_KEY_STORAGE, makeGuestKey()));
  readonly organizationId = signal<string>(readStored(CONSUMER_ORG_STORAGE, '22222222-2222-4222-8222-222222222222'));

  constructor() {
    writeStored(CONSUMER_KEY_STORAGE, this.consumerKey());
    writeStored(CONSUMER_ORG_STORAGE, this.organizationId());
  }

  setConsumerKey(key: string): void {
    const trimmed = key.trim();
    if (trimmed.length < 4) {
      return;
    }
    this.consumerKey.set(trimmed);
    writeStored(CONSUMER_KEY_STORAGE, trimmed);
  }

  setOrganizationId(id: string): void {
    const trimmed = id.trim();
    if (trimmed.length === 0) {
      return;
    }
    this.organizationId.set(trimmed);
    writeStored(CONSUMER_ORG_STORAGE, trimmed);
  }
}