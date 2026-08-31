import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';

import { AdvancedLinkOptions } from './advanced-link-options';
import { ExpirationPolicy } from './create-link.models';

describe('AdvancedLinkOptions', () => {
  let fixture: ComponentFixture<AdvancedLinkOptions>;
  let alias: FormControl<string>;
  let expirationPolicy: FormControl<ExpirationPolicy>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AdvancedLinkOptions] }).compileComponents();
    fixture = TestBed.createComponent(AdvancedLinkOptions);
    alias = new FormControl('', { nonNullable: true });
    expirationPolicy = new FormControl<ExpirationPolicy>('THIRTY_DAYS', { nonNullable: true });
    fixture.componentRef.setInput('alias', alias);
    fixture.componentRef.setInput('expirationPolicy', expirationPolicy);
    fixture.componentRef.setInput('aliasSuggestions', []);
    fixture.componentRef.setInput('regionId', 'test-advanced-options');
    fixture.detectChanges();
  });

  it('starts collapsed with a persistent inert disclosure region', () => {
    const toggle = fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement;
    const region = fixture.nativeElement.querySelector('#test-advanced-options') as HTMLElement;

    expect(toggle.type).toBe('button');
    expect(toggle.textContent).toContain('Opciones avanzadas');
    expect(toggle.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('test-advanced-options');
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('aria-labelledby')).toBe(toggle.id);
    expect(region.getAttribute('aria-hidden')).toBe('true');
    expect(region.hasAttribute('inert')).toBe(true);
    expect(region.querySelector('#test-advanced-options-alias')).not.toBeNull();
  });

  it('expands the associated region with the exact policies and 30-day default', () => {
    expand();

    const toggle = fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement;
    const region = fixture.nativeElement.querySelector('#test-advanced-options') as HTMLElement;
    const select = fixture.nativeElement.querySelector(
      '#test-advanced-options-expiration',
    ) as HTMLSelectElement;

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('aria-labelledby')).toBe(toggle.id);
    expect(region.hasAttribute('aria-hidden')).toBe(false);
    expect(region.hasAttribute('inert')).toBe(false);
    expect([...select.options].map((option) => [option.value, option.textContent])).toEqual([
      ['ONE_DAY', '1 día'],
      ['SEVEN_DAYS', '7 días'],
      ['THIRTY_DAYS', '30 días'],
      ['NINETY_DAYS', '90 días'],
      ['NEVER', 'No expira'],
    ]);
    expect(select.value).toBe('THIRTY_DAYS');
  });

  it('collapses the same region back to inert semantics', () => {
    const region = fixture.nativeElement.querySelector('#test-advanced-options') as HTMLElement;
    expand();

    (fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#test-advanced-options')).toBe(region);
    expect(region.getAttribute('aria-hidden')).toBe('true');
    expect(region.hasAttribute('inert')).toBe(true);
  });

  it('applies a suggestion without submitting and restores focus to the alias', () => {
    fixture.componentRef.setInput('aliasSuggestions', ['my-story-go']);
    fixture.detectChanges();
    expand();

    (fixture.nativeElement.querySelector('.alias-suggestion') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(alias.value).toBe('my-story-go');
    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('#test-advanced-options-alias'),
    );
  });

  function expand(): void {
    (fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
  }
});
