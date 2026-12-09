import { Injectable, signal } from '@angular/core';
import type { ToastVariant } from './toast.component';

export interface ToastItem {
  readonly id: number;
  readonly variant: ToastVariant;
  readonly title: string;
  readonly message: string;
  readonly duration: number;
}

export interface ToastOptions {
  readonly title?: string;
  readonly duration?: number;
}

const DEFAULT_DURATION = 5000;

/**
 * ToastService — app-wide toast store.
 *
 * Push toasts from any component/service; render them once with
 * <jip-toast-container> (usually in the app shell). Auto-dismiss is
 * handled by jip-toast timers calling back into dismiss().
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly items = signal<ToastItem[]>([]);

  readonly toasts = this.items.asReadonly();

  push(variant: ToastVariant, message: string, options?: ToastOptions): number {
    const id = this.nextId;
    this.nextId += 1;
    const item: ToastItem = {
      id,
      variant,
      title: options?.title ?? '',
      message,
      duration: options?.duration ?? DEFAULT_DURATION,
    };
    this.items.update((list) => [...list, item]);
    return id;
  }

  success(message: string, options?: ToastOptions): number {
    return this.push('success', message, options);
  }

  error(message: string, options?: ToastOptions): number {
    return this.push('danger', message, options);
  }

  warning(message: string, options?: ToastOptions): number {
    return this.push('warning', message, options);
  }

  info(message: string, options?: ToastOptions): number {
    return this.push('info', message, options);
  }

  dismiss(id: number): void {
    this.items.update((list) => list.filter((t) => t.id !== id));
  }

  clear(): void {
    this.items.set([]);
  }
}
