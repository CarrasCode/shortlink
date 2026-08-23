import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnalyticsPanel } from '../../shared/analytics/analytics-panel';
import { AnalyticsView } from '../../shared/analytics/analytics.models';

@Component({
  selector: 'app-home-sections',
  imports: [RouterLink, AnalyticsPanel],
  templateUrl: './home-sections.html',
  styleUrl: './home-sections.scss',
})
export class HomeSections {
  readonly active = input(false);
  protected readonly sampleAnalytics: AnalyticsView = {
    lifetimeTotal: 184,
    daily: [
      { date: '2026-08-17', count: 18 }, { date: '2026-08-18', count: 24 },
      { date: '2026-08-19', count: 21 }, { date: '2026-08-20', count: 37 },
      { date: '2026-08-21', count: 29 }, { date: '2026-08-22', count: 31 },
      { date: '2026-08-23', count: 24 },
    ],
    botTotals: { NOT_IDENTIFIED_AS_BOT: 159, BOT_IDENTIFIED: 25 },
  };
}
