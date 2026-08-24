import { TestBed } from '@angular/core/testing';

import { NotificationStore } from './notification-store';

describe('NotificationStore', () => {
  let store: NotificationStore;

  beforeEach(() => {
    vi.useFakeTimers();
    store = TestBed.inject(NotificationStore);
    store.clear();
  });

  afterEach(() => {
    store.clear();
    vi.useRealTimers();
  });

  it('auto-dismisses success notifications deterministically', () => {
    store.success('Enlace copiado.');
    expect(store.notifications()).toHaveLength(1);
    vi.advanceTimersByTime(4_999);
    expect(store.notifications()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(store.notifications()).toHaveLength(0);
  });

  it('pauses a success timer while the notification is being inspected', () => {
    const id = store.success('Código QR descargado.');
    vi.advanceTimersByTime(2_000);
    store.pause(id);
    vi.advanceTimersByTime(10_000);
    expect(store.notifications()).toHaveLength(1);
    store.resume(id);
    vi.advanceTimersByTime(2_999);
    expect(store.notifications()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(store.notifications()).toHaveLength(0);
  });

  it('resumes only after overlapping hover and focus pauses have both ended', () => {
    const id = store.success('Enlace copiado.');
    vi.advanceTimersByTime(2_000);
    store.pause(id, 'hover');
    store.pause(id, 'focus');

    store.resume(id, 'hover');
    vi.advanceTimersByTime(10_000);
    expect(store.notifications()).toHaveLength(1);

    store.resume(id, 'focus');
    vi.advanceTimersByTime(2_999);
    expect(store.notifications()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(store.notifications()).toHaveLength(0);
  });

  it('keeps errors persistent and deduplicates keyed notices', () => {
    const first = store.error('No pudimos restaurar tu sesión.', 'session-security');
    const repeated = store.error('No pudimos restaurar tu sesión.', 'session-security');
    vi.advanceTimersByTime(60_000);
    expect(repeated).toBe(first);
    expect(store.notifications()).toHaveLength(1);
    store.dismiss(first);
    expect(store.notifications()).toHaveLength(0);
  });
});
