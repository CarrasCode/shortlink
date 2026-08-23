import { Component, input } from '@angular/core';
import { AnalyticsView } from './analytics.models';
import { BotClassificationChart } from './bot-classification-chart';
import { DailyEvolutionChart } from './daily-evolution-chart';
import { RedirectSummary } from './redirect-summary';

@Component({
  selector: 'app-analytics-panel',
  imports: [RedirectSummary, DailyEvolutionChart, BotClassificationChart],
  templateUrl: './analytics-panel.html',
  styleUrl: './analytics-panel.scss',
})
export class AnalyticsPanel {
  readonly data = input.required<AnalyticsView>();
  readonly example = input(false);
}
