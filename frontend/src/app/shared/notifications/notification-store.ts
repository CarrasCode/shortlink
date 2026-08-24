import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type NotificationKind = 'success' | 'info' | 'error';

export interface AppNotification {
  id: number;
  kind: NotificationKind;
  message: string;
  persistent: boolean;
  key?: string;
}

interface TimerState {
  handle?: ReturnType<typeof setTimeout>;
  remaining: number;
  startedAt: number;
  pauseReasons: Set<string>;
}

const SUCCESS_DURATION = 5_000;

@Injectable({ providedIn: 'root' })
export class NotificationStore {
  readonly notifications = signal<AppNotification[]>([]);
  private readonly timers = new Map<number, TimerState>();
  private nextId = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  success(message: string): number {
    return this.show('success', message, { duration: SUCCESS_DURATION });
  }

  error(message: string, key?: string): number {
    return this.show('error', message, { persistent: true, key });
  }

  show(
    kind: NotificationKind,
    message: string,
    options: { duration?: number; persistent?: boolean; key?: string } = {},
  ): number {
    const existing = options.key
      ? this.notifications().find((notification) => notification.key === options.key)
      : undefined;
    if (existing) return existing.id;

    const id = ++this.nextId;
    const persistent = options.persistent ?? kind === 'error';
    this.notifications.update((items) => [
      ...items,
      { id, kind, message, persistent, key: options.key },
    ]);
    if (!persistent) this.startTimer(id, options.duration ?? SUCCESS_DURATION);
    return id;
  }

  dismiss(id: number): void {
    this.stopTimer(id);
    this.notifications.update((items) => items.filter((item) => item.id !== id));
  }

  dismissByKey(key: string): void {
    const notification = this.notifications().find((item) => item.key === key);
    if (notification) this.dismiss(notification.id);
  }

  pause(id: number, reason = 'interaction'): void {
    const timer = this.timers.get(id);
    if (!timer) return;
    timer.pauseReasons.add(reason);
    if (!timer.handle) return;
    clearTimeout(timer.handle);
    timer.handle = undefined;
    timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt));
  }

  resume(id: number, reason = 'interaction'): void {
    const timer = this.timers.get(id);
    if (!timer) return;
    timer.pauseReasons.delete(reason);
    if (timer.pauseReasons.size || timer.handle) return;
    this.startTimer(id, timer.remaining);
  }

  clear(): void {
    for (const id of this.timers.keys()) this.stopTimer(id);
    this.notifications.set([]);
  }

  private startTimer(id: number, duration: number): void {
    const timer: TimerState = this.timers.get(id) ?? {
      remaining: duration,
      startedAt: 0,
      pauseReasons: new Set(),
    };
    timer.remaining = duration;
    timer.startedAt = Date.now();
    timer.handle = setTimeout(() => this.dismiss(id), duration);
    this.timers.set(id, timer);
  }

  private stopTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer?.handle) clearTimeout(timer.handle);
    this.timers.delete(id);
  }
}
