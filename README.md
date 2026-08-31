# ShortLink

Acorte una URL sin crear una cuenta o gestione enlaces y analíticas desde una cuenta verificada.

[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](backend/pom.xml)
[![Spring Boot 3.5.9](https://img.shields.io/badge/Spring_Boot-3.5.9-6DB33F?logo=springboot&logoColor=white)](backend/pom.xml)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](frontend/package.json)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-2F855A)](LICENSE)

**Español** | [English](README.en.md) · [Aplicación](https://curtu.link/) · [Repositorio](https://github.com/CarrasCode/shortlink)

Este documento describe el estado confirmado en Git. La aplicación pública puede ejecutar otra revisión.

## Capacidades

- **Enlaces:** creación anónima o autenticada, alias personalizados y vencimiento a 1, 7, 30 o 90 días, o sin vencimiento. Los enlaces anónimos vencen a los 30 días.
- **Gestión privada:** búsqueda y filtros, paginación con cursores firmados, eliminación lógica y restauración durante 30 días.
- **Analíticas del titular:** totales globales y por enlace, evolución diaria, histórico acumulado, clasificación de bots y agrupación opcional por país.
- **Identidad y seguridad:** registro, verificación de correo, recuperación de cuenta, JWT en cookies `HttpOnly`, rotación y revocación de tokens, detección de reutilización y protección CSRF.
- **Extensión Chromium:** la extensión Manifest V3 incluida en el repositorio acorta URL HTTP(S) desde el menú contextual. Está probada, validada y puede empaquetarse localmente; no se afirma que esté publicada en Chrome Web Store.

Los enlaces anónimos no generan analíticas. Durante una redirección, la IP y el `User-Agent` solo se procesan de forma transitoria para resolver el país opcional y clasificar bots; no se guardan en los agregados.

## Funciones opcionales

| Integración | Comportamiento                                                                                    | Valor predeterminado                       |
| ----------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| País        | Consulta una base GeoLite2 local cuando se configura.                                             | `ANALYTICS_COUNTRY_ENABLED=false`          |
| Reputación  | Google Web Risk revisa destinos en los modos `observe` o `enforce`.                               | `SHORTLINK_REPUTATION_MODE=disabled`       |
| Correo      | SMTP entrega mensajes de verificación y recuperación cuando hay credenciales y remitente válidos. | `IDENTITY_EMAIL_MODE=log`; no envía correo |

## Arquitectura

ShortLink es un monolito modular por funcionalidad. Angular sirve los recorridos públicos y privados, Spring Boot contiene las reglas de negocio y PostgreSQL es la fuente de verdad.

```mermaid
flowchart LR
    client["Navegador o extensión"] --> edge["Caddy: TLS y mismo origen"]
    edge --> ui[Angular]
    edge --> api[Spring Boot]
    api --> db[(PostgreSQL)]
    api -. opcional .-> services["GeoLite2 · Web Risk · SMTP"]
```

## Inicio local

Requisitos: Docker con Compose, Java 21 y Node.js `24.19.0`, fijado en [`frontend/.node-version`](frontend/.node-version).

1. Cree la configuración local:

   ```bash
   test -e .env.local || cp .env.example .env.local
   ```

2. Defina `SHORTLINK_PUBLIC_ORIGIN=http://localhost:4200` en `.env.local`. Genere dos secretos independientes y sustituya allí las asignaciones correspondientes:

   ```bash
   node -e 'const { randomBytes } = require("node:crypto"); for (const name of ["SHORTLINK_CURSOR_SECRET", "SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET"]) console.log(name + "=" + randomBytes(32).toString("hex"));'
   ```

   `.env.local` se carga como código de shell: use asignaciones de una sola línea, sin espacios, comillas ni metacaracteres, y no añada el archivo a Git.

3. Cargue la configuración, genere claves RSA efímeras e inicie PostgreSQL y el backend:

   ```bash
   set -a
   . ./.env.local
   set +a
   eval "$(node frontend/e2e/support/provision-jwt.mjs)"
   docker compose --env-file .env.local up -d --wait postgres
   (cd backend && ./mvnw spring-boot:run)
   ```

4. En otra terminal, inicie Angular:

   ```bash
   (cd frontend && npm ci && npm start)
   ```

Abra `http://localhost:4200/`. Consulte la [configuración del backend](backend/src/main/resources/application.yml), la [guía del frontend](frontend/README.md) y la [guía de despliegue](deploy/production/README.md) para otros entornos.

## Verificación

```bash
docker compose config --quiet
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
(cd frontend && npm ci && npm test -- --watch=false && npm run build)
(cd extension && npm test && npm run validate && npm run package)
```

La selección normal de Maven usada por `test` y `verify` excluye las clases `*IT`. Con Docker disponible, ejecútelas explícitamente:

```bash
(cd backend && ./mvnw -Dtest='*IT' test)
```

La extensión no tiene dependencias externas; no ejecute `npm install` ni `npm ci` dentro de `extension/`. Las comprobaciones operativas están en la [guía de producción](deploy/production/README.md).

## Despliegue y límites

El flujo de producción solo acepta un `HEAD` confirmado y sin cambios locales. Antes de activar la aplicación, crea un backup de PostgreSQL y prueba una restauración aislada; el rollback recupera imágenes de aplicación, no datos ni migraciones. El backup permanece en el mismo VPS, por lo que no ofrece recuperación ante la pérdida del servidor.

## Documentación

- [Dirección de producto y límites](docs/product/shortlink-product-brief.md)
- [Arquitectura del gateway](docs/architecture/production-edge-gateway.md)
- [Política de privacidad](https://curtu.link/app/privacidad)
- [Operación del despliegue](deploy/production/README.md)
- [Licencia MIT](LICENSE)
