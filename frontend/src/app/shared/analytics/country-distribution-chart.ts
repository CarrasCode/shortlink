import { Component, computed, input } from '@angular/core';
import { BarChart, type BarSeriesOption } from 'echarts/charts';
import {
  AriaComponent,
  GridComponent,
  TooltipComponent,
  type GridComponentOption,
  type TooltipComponentOption,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import type { ComposeOption } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { reducedMotionPreference } from './reduced-motion';

echarts.use([BarChart, GridComponent, TooltipComponent, AriaComponent, SVGRenderer]);
type CountryOption = ComposeOption<BarSeriesOption | GridComponentOption | TooltipComponentOption>;

@Component({
  selector: 'app-country-distribution-chart',
  imports: [NgxEchartsDirective],
  providers: [provideEchartsCore({ echarts })],
  template: `
    @if (entries().length) {
      <div
        class="chart"
        echarts
        [options]="options()"
        [initOpts]="{ renderer: 'svg' }"
        [autoResize]="true"
      ></div>
      <table>
        <caption>
          Distribución de redirecciones por país
        </caption>
        <thead>
          <tr>
            <th>Posición</th>
            <th>País o agrupación</th>
            <th>Redirecciones</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of entries(); track entry.key; let rank = $index) {
            <tr>
              <td>{{ rank + 1 }}</td>
              <th scope="row">{{ entry.label }}</th>
              <td>{{ entry.count }}</td>
            </tr>
          }
        </tbody>
      </table>
    } @else {
      <p class="empty">Todavía no hay distribución por país.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      max-width: 100%;
    }
    .chart {
      width: 100%;
      height: 12rem;
      overflow: hidden;
    }
    table {
      width: 100%;
      margin-top: 0.75rem;
      border-collapse: collapse;
      font-size: 0.75rem;
    }
    caption {
      padding-bottom: 0.45rem;
      color: var(--warm-gray);
      text-align: left;
    }
    th,
    td {
      padding: 0.4rem 0.35rem;
      border-top: 1px solid var(--border);
      text-align: left;
    }
    td:last-child {
      font-family: var(--mono);
      text-align: right;
    }
    .empty {
      margin: 1rem 0 0;
      color: var(--warm-gray);
      font-size: 0.8rem;
    }
  `,
})
export class CountryDistributionChart {
  readonly countries = input.required<Record<string, number>>();
  readonly entries = computed(() =>
    Object.entries(this.countries())
      .map(([key, count]) => ({ key, count, label: countryLabel(key) }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  );
  private readonly reducedMotion = reducedMotionPreference();
  readonly options = computed<CountryOption>(() => {
    const entries = this.entries();
    return {
      animation: !this.reducedMotion(),
      animationDuration: this.reducedMotion() ? 0 : 420,
      aria: {
        enabled: true,
        description:
          'Clasificación ordenada de redirecciones activas observadas por país o agrupación.',
      },
      grid: { left: 105, right: 20, top: 8, bottom: 8, containLabel: false },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      xAxis: { type: 'value', show: false, minInterval: 1 },
      yAxis: {
        type: 'category',
        inverse: true,
        data: entries.map(({ label }) => label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { width: 96, overflow: 'truncate', color: '#201F1A', fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: entries.map(({ count }, index) => ({
            value: count,
            itemStyle: { color: index === 0 ? '#C83E16' : '#8B8175' },
          })),
          barMaxWidth: 20,
          label: { show: true, position: 'right', color: '#201F1A', fontFamily: 'monospace' },
          borderRadius: [0, 5, 5, 0],
        },
      ],
    };
  });
}

function countryLabel(key: string): string {
  if (key === 'Unknown') return 'Desconocido (Unknown)';
  if (key === 'Other') return 'Otros (Other)';
  try {
    return new Intl.DisplayNames(['es'], { type: 'region' }).of(key) ?? key;
  } catch {
    return key;
  }
}
