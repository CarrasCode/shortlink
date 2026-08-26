package com.shortlink.url.infrastructure.http;

final class MissingLinkPage {
    static final String HTML = """
            <!doctype html>
            <html lang="es">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <meta name="robots" content="noindex">
              <title>Enlace no disponible | curtu.</title>
              <style>
                :root {
                  color-scheme: light;
                  --ivory: #fff8ed;
                  --surface: #fffdf8;
                  --carbon: #201f1a;
                  --coral: #c83e16;
                  --coral-hover: #a93416;
                  --soft-coral: #ffe1d3;
                  --warm-gray: #746f66;
                  --border: #d8cfc2;
                }
                * { box-sizing: border-box; }
                html { min-width: 20rem; color: var(--carbon); background: var(--ivory); }
                body {
                  min-height: 100dvh;
                  margin: 0;
                  font-family: ui-rounded, "Trebuchet MS", system-ui, sans-serif;
                }
                .shell { width: min(100% - 2rem, 76rem); margin-inline: auto; }
                header { padding-block: 1.1rem; border-bottom: 1px solid var(--border); }
                .brand {
                  display: inline-flex;
                  min-height: 2.75rem;
                  align-items: center;
                  color: inherit;
                  font-size: 1.8rem;
                  font-weight: 800;
                  letter-spacing: -.07em;
                  text-decoration: none;
                }
                .brand::after {
                  width: .38rem;
                  height: .38rem;
                  margin: .9rem 0 0 .08rem;
                  border-radius: 50%;
                  background: var(--coral);
                  content: "";
                }
                main {
                  display: grid;
                  grid-template-columns: minmax(0, 1fr) minmax(18rem, .8fr);
                  gap: clamp(2rem, 8vw, 7rem);
                  align-items: center;
                  min-height: calc(100dvh - 5rem);
                  padding-block: clamp(3rem, 9vw, 7rem);
                }
                .code {
                  margin: 0 0 .8rem;
                  color: var(--coral);
                  font-size: .85rem;
                  font-weight: 800;
                  letter-spacing: .08em;
                  text-transform: uppercase;
                }
                h1 {
                  max-width: 12ch;
                  margin: 0 0 1.25rem;
                  font-size: clamp(3.2rem, 8vw, 7rem);
                  line-height: .91;
                  letter-spacing: -.075em;
                }
                .message {
                  max-width: 34rem;
                  margin: 0;
                  color: var(--warm-gray);
                  font-size: clamp(1.05rem, 2vw, 1.3rem);
                  line-height: 1.55;
                }
                .card {
                  position: relative;
                  padding: clamp(1.5rem, 5vw, 3rem);
                  overflow: hidden;
                  border: 1px solid var(--border);
                  border-radius: 1.2rem;
                  background: var(--surface);
                  box-shadow: 0 1rem 2.5rem rgb(69 47 31 / .08);
                }
                .card::before {
                  position: absolute;
                  inset: 0 0 auto;
                  height: .45rem;
                  background: var(--soft-coral);
                  content: "";
                }
                .card p { margin: 0 0 1.5rem; line-height: 1.55; }
                .action {
                  display: inline-flex;
                  min-height: 3rem;
                  align-items: center;
                  justify-content: center;
                  padding: .7rem 1.2rem;
                  border-radius: .75rem;
                  color: #fff;
                  background: var(--coral);
                  font-weight: 750;
                  text-decoration: none;
                }
                .action:hover { background: var(--coral-hover); }
                a:focus-visible { outline: 3px solid var(--coral); outline-offset: 3px; }
                ::selection { color: var(--carbon); background: var(--soft-coral); }
                @media (max-width: 46rem) {
                  main { grid-template-columns: 1fr; min-height: auto; }
                  h1 { max-width: 10ch; }
                }
              </style>
            </head>
            <body>
              <header class="shell"><a class="brand" href="/" aria-label="Inicio de curtu">curtu</a></header>
              <main class="shell">
                <section aria-labelledby="missing-title">
                  <p class="code">Error 404</p>
                  <h1 id="missing-title">Este enlace no está disponible.</h1>
                  <p class="message">Comprueba la dirección o vuelve al inicio para acortar otro enlace.</p>
                </section>
                <aside class="card" aria-label="Volver al inicio">
                  <p>En curtu puedes convertir una URL larga en un enlace corto listo para compartir.</p>
                  <a class="action" href="/">Acortar un enlace</a>
                </aside>
              </main>
            </body>
            </html>
            """;

    private MissingLinkPage() { }
}
