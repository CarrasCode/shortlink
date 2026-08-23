import { Component, computed, input } from '@angular/core';
import { BarChart, type BarSeriesOption } from 'echarts/charts';
import { AriaComponent, GridComponent, TooltipComponent, type GridComponentOption, type TooltipComponentOption } from 'echarts/components';
import * as echarts from 'echarts/core';
import type { ComposeOption } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { botBreakdown } from './analytics.models';
import { reducedMotionPreference } from './reduced-motion';

echarts.use([BarChart, GridComponent, TooltipComponent, AriaComponent, SVGRenderer]);

type BotOption = ComposeOption<BarSeriesOption | GridComponentOption | TooltipComponentOption>;

@Component({
  selector: 'app-bot-classification-chart',
  imports: [NgxEchartsDirective],
  providers: [provideEchartsCore({ echarts })],
  template: `
    <div class="chart" echarts [options]="options()" [initOpts]="{ renderer: 'svg' }" [autoResize]="true"></div>
    @let values = breakdown();
    <dl class="chart-summary"><dt>Sin automatización identificada</dt><dd>{{ values.normal }}</dd><dt>Automatizadas</dt><dd>{{ values.automated }}</dd></dl>
  `,
  styles: `:host { display: block; min-width: 0; max-width: 100%; } .chart { width: 100%; max-width: 100%; height: 9rem; overflow: hidden; } .chart-summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .35rem .75rem; margin: .5rem 0 0; color: var(--warm-gray); font-size: .75rem; } .chart-summary dd { margin: 0; color: var(--carbon); font-family: var(--mono); }`,
})
export class BotClassificationChart {
  readonly totals = input.required<Record<string, number>>();
  readonly breakdown = computed(() => botBreakdown(this.totals()));
  private readonly reducedMotion = reducedMotionPreference();
  readonly options = computed<BotOption>(() => {
    const values = this.breakdown();
    return {
      animation: !this.reducedMotion(),
      animationDuration: this.reducedMotion() ? 0 : 420,
      aria: { enabled: true, description: 'Comparación entre redirecciones sin automatización identificada y automatizadas.' },
      grid: { left: 92, right: 8, top: 8, bottom: 8, containLabel: false },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      xAxis: { type: 'value', show: false, minInterval: 1 },
      yAxis: { type: 'category', data: ['Automatizadas', 'Sin identificar'], axisLine: { show: false }, axisTick: { show: false }, axisLabel: { width: 82, overflow: 'truncate', color: '#201F1A', fontSize: 11 } },
      series: [{ type: 'bar', data: [{ value: values.automated, itemStyle: { color: '#746F66' } }, { value: values.normal, itemStyle: { color: '#C83E16' } }], barWidth: 18, label: { show: true, position: 'insideRight', color: '#FFFFFF', fontFamily: 'monospace', fontWeight: 700 }, borderRadius: [0, 5, 5, 0] }],
    };
  });
}
