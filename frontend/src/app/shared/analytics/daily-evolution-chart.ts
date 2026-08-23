import { Component, computed, input } from '@angular/core';
import { LineChart, type LineSeriesOption } from 'echarts/charts';
import { AriaComponent, GridComponent, TooltipComponent, type GridComponentOption, type TooltipComponentOption } from 'echarts/components';
import * as echarts from 'echarts/core';
import type { ComposeOption } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { reducedMotionPreference } from './reduced-motion';

echarts.use([LineChart, GridComponent, TooltipComponent, AriaComponent, SVGRenderer]);

type DailyOption = ComposeOption<LineSeriesOption | GridComponentOption | TooltipComponentOption>;

@Component({
  selector: 'app-daily-evolution-chart',
  imports: [NgxEchartsDirective],
  providers: [provideEchartsCore({ echarts })],
  template: `
    <div class="chart" echarts [options]="options()" [initOpts]="{ renderer: 'svg' }" [autoResize]="true"></div>
    <table class="sr-only">
      <caption>Evolución diaria de redirecciones activas observadas</caption>
      <thead><tr><th>Fecha UTC</th><th>Redirecciones</th></tr></thead>
      <tbody>@for (day of data(); track day.date) { <tr><td>{{ day.date }}</td><td>{{ day.count }}</td></tr> }</tbody>
    </table>
  `,
  styles: `:host { display: block; min-width: 0; max-width: 100%; } .chart { width: 100%; max-width: 100%; height: 15rem; overflow: hidden; }`,
})
export class DailyEvolutionChart {
  readonly data = input.required<{ date: string; count: number }[]>();
  private readonly reducedMotion = reducedMotionPreference();
  readonly options = computed<DailyOption>(() => ({
    animation: !this.reducedMotion(),
    animationDuration: this.reducedMotion() ? 0 : 420,
    aria: { enabled: true, description: 'Gráfico de la evolución diaria de redirecciones activas observadas.' },
    grid: { left: 10, right: 12, top: 18, bottom: 28, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value: unknown) => `${value} redirecciones` },
    xAxis: { type: 'category', boundaryGap: false, data: this.data().map(({ date }) => date.slice(5)), axisLine: { lineStyle: { color: '#CFC5B7' } }, axisLabel: { color: '#746F66' } },
    yAxis: { type: 'value', minInterval: 1, axisLabel: { color: '#746F66' }, splitLine: { lineStyle: { color: '#E7DED2' } } },
    series: [{ type: 'line', data: this.data().map(({ count }) => count), smooth: .28, symbol: 'circle', symbolSize: 7, lineStyle: { width: 3, color: '#F45D2D' }, itemStyle: { color: '#F45D2D' }, areaStyle: { color: 'rgba(244, 93, 45, .14)' } }],
  }));
}
