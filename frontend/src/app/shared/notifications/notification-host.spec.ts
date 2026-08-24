import { TestBed } from '@angular/core/testing';

import { NotificationHost } from './notification-host';
import { NotificationStore } from './notification-store';

describe('NotificationHost', () => {
  it('uses polite status and assertive alert semantics with keyboard dismissal', () => {
    const fixture = TestBed.createComponent(NotificationHost);
    const store = TestBed.inject(NotificationStore);
    store.clear();
    store.success('Enlace copiado.');
    store.error('No pudimos eliminar el enlace.');
    fixture.detectChanges();

    const notices = fixture.nativeElement.querySelectorAll('.notification');
    expect(notices[0].getAttribute('role')).toBe('status');
    expect(notices[0].getAttribute('aria-live')).toBe('polite');
    expect(notices[1].getAttribute('role')).toBe('alert');
    expect(notices[1].getAttribute('aria-live')).toBe('assertive');
    const dismiss = notices[1].querySelector('button') as HTMLButtonElement;
    dismiss.focus();
    expect(document.activeElement).toBe(dismiss);
    dismiss.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('No pudimos eliminar');
    store.clear();
  });
});
