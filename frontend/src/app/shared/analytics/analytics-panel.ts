import { Component, input } from '@angular/core';
import { AnalyticsView } from './analytics.models';
import { BotClassificationChart } from './bot-classification-chart';
import { DailyEvolutionChart } from './daily-evolution-chart';
import { RedirectSummary } from './redirect-summary';
import { CountryDistributionChart } from './country-distribution-chart';

@Component({
  selector: 'app-analytics-panel',
  imports: [RedirectSummary, DailyEvolutionChart, BotClassificationChart, CountryDistributionChart],
  templateUrl: './analytics-panel.html',
  styleUrl: './analytics-panel.scss',
})
export class AnalyticsPanel {
  readonly data = input.required<AnalyticsView>();
  readonly example = input(false);
  readonly title = input<string>();
  readonly ariaLabel = input<string>();

  protected formatDate(value: string): string {
    return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date(`${value}T00:00:00Z`),
    );
  }

  protected formatInstant(value: string): string {
    return new Intl.DateTimeFormat('es', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(new Date(value));
  }
}
