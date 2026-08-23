import { TestBed } from '@angular/core/testing';
import { BotClassificationChart } from './bot-classification-chart';
import { DailyEvolutionChart } from './daily-evolution-chart';

describe('analytics chart preferences', () => {
  it('reacts to reduced-motion changes without removing textual analytics', async () => {
    const updates: ((event: { matches: boolean }) => void)[] = [];
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => {
          updates.push(listener);
        },
        removeEventListener: vi.fn(),
      })),
    );

    try {
      await TestBed.configureTestingModule({
        imports: [DailyEvolutionChart, BotClassificationChart],
      }).compileComponents();
      const daily = TestBed.createComponent(DailyEvolutionChart);
      daily.componentRef.setInput('data', [{ date: '2026-08-23', count: 4 }]);
      const bots = TestBed.createComponent(BotClassificationChart);
      bots.componentRef.setInput('totals', {
        NOT_IDENTIFIED_AS_BOT: 3,
        BOT_IDENTIFIED: 1,
      });

      expect(daily.componentInstance.options()['animation']).toBe(true);
      expect(bots.componentInstance.options()['animationDuration']).toBe(420);
      updates.forEach((update) => update({ matches: true }));
      expect(daily.componentInstance.options()['animation']).toBe(false);
      expect(daily.componentInstance.options()['animationDuration']).toBe(0);
      expect(bots.componentInstance.options()['animation']).toBe(false);

      bots.detectChanges();
      expect(bots.nativeElement.textContent).toContain('Sin automatización identificada');
      expect(bots.nativeElement.textContent).toContain('Automatizadas');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
