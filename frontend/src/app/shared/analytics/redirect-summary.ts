import { Component, input } from '@angular/core';

@Component({
  selector: 'app-redirect-summary',
  template: `
    <article class="summary" aria-labelledby="redirect-total-label">
      <p id="redirect-total-label">Redirecciones activas observadas</p>
      <strong>{{ total() }}</strong>
      <small>Respuestas 302 registradas, no visitas al destino.</small>
    </article>
  `,
  styles: `
    .summary { display: grid; gap: .35rem; height: 100%; padding: 1.4rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--ivory); }
    p, small { margin: 0; color: var(--warm-gray); }
    p { font-size: .84rem; font-weight: 700; }
    strong { font: 650 clamp(3.4rem, 8vw, 5.8rem)/.95 var(--mono); letter-spacing: -.08em; }
    small { align-self: end; max-width: 22rem; line-height: 1.45; }
  `,
})
export class RedirectSummary {
  readonly total = input.required<number>();
}
