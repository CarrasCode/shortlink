import { DestroyRef, Signal, inject, signal } from '@angular/core';

export function reducedMotionPreference(): Signal<boolean> {
  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = signal(media?.matches ?? false);
  const update = (event: MediaQueryListEvent) => reduced.set(event.matches);
  media?.addEventListener('change', update);
  inject(DestroyRef).onDestroy(() => media?.removeEventListener('change', update));
  return reduced.asReadonly();
}
