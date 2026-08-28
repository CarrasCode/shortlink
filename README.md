# ShortLink

> Acortador de URL full stack orientado a producción, con flujos seguros para propietarios, analítica con minimización de datos y despliegues reproducibles.

[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](backend/pom.xml)
[![Spring Boot 3.5.9](https://img.shields.io/badge/Spring_Boot-3.5.9-6DB33F?logo=springboot&logoColor=white)](backend/pom.xml)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](frontend/package.json)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-2F855A)](LICENSE)

**Español** | [English](README.en.md) · [Aplicación en producción](https://curtu.link/) · [Estado actual](docs/context/CURRENT.md)

ShortLink permite crear enlaces anónimos o administrarlos desde una cuenta verificada. PostgreSQL conserva el estado autoritativo; Spring Boot resuelve redirecciones y reglas de negocio; Angular ofrece los recorridos públicos y privados. El repositorio reúne la aplicación, sus pruebas y los contratos de despliegue que operan la instancia pública.

## Capacidades implementadas

| Área       | Alcance actual                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Enlaces     | Creación anónima y autenticada, códigos Base62, alias personalizados inmutables y redirecciones persistentes          |
| Identidad   | Registro, verificación de correo, recuperación, JWT en cookies HttpOnly, rotación, revocación y protección CSRF     |
| Gestión    | Inventario por propietario, búsqueda, cursores firmados, borrado lógico y restauración durante 30 días               |
| Analítica  | Agregados diarios y acumulados por propietario, clasificación de bots y procesamiento transitorio de IP y User-Agent    |
| Protección | Límites diferenciados por propietario e IP seudonimizada con HMAC; revisión asíncrona de destinos con Google Web Risk |
| Entrega     | CI para backend, frontend y Playwright; imágenes de producción, validación de secretos y rollback de aplicación      |

La resolución por país está implementada como capacidad opcional y permanece desactivada por defecto. Redis, Kafka y OpenAPI siguen diferidos hasta que una capacidad concreta los necesite.

## Arquitectura

ShortLink es un monolito modular organizado por funcionalidad. El backend mantiene límites de dominio, aplicación e infraestructura dentro de cada módulo; PostgreSQL es la única fuente de verdad. En producción, Caddy termina TLS y conserva el mismo origen para la SPA, la API y las redirecciones.

```mermaid
flowchart LR
    browser["Navegador"] --> caddy["Caddy<br/>TLS y mismo origen"]
    caddy --> frontend["Angular"]
    caddy --> backend["Spring Boot"]
    backend --> postgres[("PostgreSQL")]
    backend -. "reputación asíncrona" .-> webrisk["Google Web Risk"]
    backend --> resend["Resend"]
```

| Ruta                                        | Responsabilidad                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| [`backend/`](backend/)                     | Java 21, Spring Boot, módulos de negocio, Flyway y pruebas                |
| [`frontend/`](frontend/)                   | Angular, Vitest y recorridos E2E con Playwright                            |
| [`deploy/production/`](deploy/production/) | Compose de producción, validación de secretos, despliegue SSH y rollback |
| [`harness/`](harness/)                     | Bancos de prueba acotados para límites de infraestructura                 |
| [`docs/`](docs/)                           | Dirección de producto, arquitectura, estado y entregas verificadas        |
| [`openspec/`](openspec/)                   | Requisitos ejecutables y evidencia histórica de cambios                   |

## Inicio rápido

Requisitos: Docker con Compose, Java 21 y Node.js `24.19.0` (fijado en [`frontend/.node-version`](frontend/.node-version)).

1. Prepare un entorno local sin sobrescribir uno existente e inicie PostgreSQL:

   ```bash
   test -e .env.local || cp .env.example .env.local
   docker compose --env-file .env.local up -d --wait postgres
   ```
2. Cargue la configuración e inicie el backend:

   ```bash
   set -a
   . ./.env.local
   set +a
   (cd backend && ./mvnw spring-boot:run)
   ```
3. En otra terminal, inicie Angular en `http://localhost:4200/`:

   ```bash
   (cd frontend && npm ci && npm start)
   ```

La configuración de ejemplo usa `SHORTLINK_REPUTATION_MODE=disabled`: no envía destinos a Google ni reclama trabajos de revisión. Para los comandos E2E y sus puertos aislados, consulte la [guía del frontend](frontend/README.md).

## Verificación local

```bash
docker compose config --quiet
docker compose up -d --wait postgres
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
(cd frontend && npm ci)
(cd frontend && npm test -- --watch=false)
(cd frontend && npm run build)
```

Las suites de integración requieren Docker. El repositorio también incluye el recorrido full stack `npm run e2e`, documentado en [`frontend/README.md`](frontend/README.md).

## Producción y seguridad

La instancia pública se ejecuta en un VPS. Caddy es el único punto de entrada, conecta los contenedores por una red dedicada y mantiene PostgreSQL en una red privada. Cada despliegue conserva imágenes ligadas al manifiesto de la versión, valida secretos y restaura un backup en una base aislada antes de activar la nueva aplicación. El rollback cambia las imágenes de frontend y backend; no revierte datos ni migraciones de Flyway.

Los siguientes límites son deliberadamente explícitos:

- El backup previo a la activación permanece en el mismo VPS. Todavía faltan backup externo cifrado, retención automática y pruebas recurrentes de restauración.
- Faltan monitorización y alertas para aplicación, base de datos, TLS, correo, reputación, backups y despliegues.
- La limpieza de imágenes y versiones es manual; GHCR y el despliegue continuo completamente automatizado siguen pendientes.
- El proyecto no declara alta disponibilidad ni recuperación completa ante desastres.
- Ninguna credencial, token, endpoint privado ni metadato analítico sin procesar debe entrar al repositorio.

Los detalles de operación, precondiciones y estado incierto están en la [guía de despliegue de producción](deploy/production/README.md).

<details>
<summary><strong>Configurar Google Web Risk</strong></summary>

### Modos de reputación

| Modo         | Configuración                               | Comportamiento                                                                                  |
| ------------ | -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `disabled` | Puede dejarse la clave vacía                | Persiste trabajos `PENDING`, pero no los reclama, no llama a Google y no bloquea redirecciones |
| `observe`  | Requiere `SHORTLINK_REPUTATION_BACKEND_KEY` | Registra veredictos sin cambiar las redirecciones                                               |
| `enforce`  | Requiere clave y aprobación operativa       | Los veredictos `BLOCKED` devuelven la respuesta genérica de enlace inexistente                |

`observe` y `enforce` impiden el arranque si la clave está vacía. El endpoint permanece fijado en `https://webrisk.googleapis.com` y el plazo de revisión es de 24 horas. El worker y el mantenimiento usan intervalos internos de 1 segundo y 1 hora; no son ajustes rutinarios de entorno. Cada consulta Lookup envía una URL codificada por solicitud GET y puede repetir `threatTypes` para evaluar varias categorías.

Antes de activar `enforce`:

1. Cree un proyecto dedicado en Google Cloud, habilite la facturación y ejecute `gcloud services enable webrisk.googleapis.com`.
2. Cree una API key restringida a Web Risk API. Si producción tiene una IP de salida estable, aplique también esa restricción.
3. Guarde la clave únicamente en `.env.local` o en el archivo protegido de producción. Nunca la confirme en Git.
4. Ejecute primero `observe` y verifique términos, facturación, divulgación del procesamiento de URL, advertencias al usuario, vigencia de veredictos, alcance de la clave, TLS y resultados observados.
5. Seleccione `enforce` sólo cuando esa evidencia sea aceptable para el despliegue.

Referencias oficiales: [detección de URL maliciosas](https://cloud.google.com/web-risk/docs/detect-malicious-urls), [Lookup API](https://cloud.google.com/web-risk/docs/lookup-api) y [gestión de API keys](https://cloud.google.com/docs/authentication/api-keys).

Las acciones manuales de aprobación, desbloqueo y repetición conservan una autorización separada. Use `SHORTLINK_REPUTATION_MAINTENANCE_ENABLED=true` junto con un actor dedicado en `SHORTLINK_REPUTATION_MAINTENANCE_ACTOR` sólo durante esas operaciones protegidas. Estas variables no habilitan endpoints públicos ni controlan el mantenimiento automático. Rote cualquier secreto que haya aparecido en logs; no lo copie en documentación ni incidencias.

</details>

<details>
<summary><strong>Configurar correo de producción con Resend</strong></summary>

El modo predeterminado es `IDENTITY_EMAIL_MODE=log`. Para entregar correo mediante Resend SMTP, configure el entorno protegido del backend con estos valores:

| Variable                               | Valor esperado                                  |
| -------------------------------------- | ----------------------------------------------- |
| `IDENTITY_EMAIL_MODE`                  | `smtp`                                          |
| `IDENTITY_EMAIL_FROM`                  | Dirección de un dominio verificado en Resend    |
| `SPRING_MAIL_HOST`                     | `smtp.resend.com`                               |
| `SPRING_MAIL_PORT`                     | `587`                                           |
| `SPRING_MAIL_USERNAME`                 | `resend`                                        |
| `SPRING_MAIL_PASSWORD`                 | API key de Resend                               |
| `SPRING_MAIL_SMTP_AUTH`                | `true`                                          |
| `SPRING_MAIL_SMTP_STARTTLS_ENABLE`     | `true`                                          |
| `SPRING_MAIL_SMTP_STARTTLS_REQUIRED`   | `true`                                          |

Resend exige un dominio verificado para el remitente. La API key usada como contraseña SMTP es secreta: guárdela únicamente en la configuración protegida del entorno de ejecución y nunca agregue una clave real al repositorio. Los correos de verificación y recuperación dirigen a las pantallas de ingreso manual y no incluyen tokens en la URL.

</details>

## Estado del proyecto

El repositorio es [público en GitHub](https://github.com/CarrasCode/shortlink) y la aplicación está activa en [`curtu.link`](https://curtu.link/). La entrega registrada verificó backend, frontend, imágenes, contrato de ejecución, TLS, salud pública y activación remota. Este cambio documental no vuelve a ejecutar esas pruebas.

El siguiente trabajo acotado es implementar backups PostgreSQL cifrados fuera del VPS con retención automática y restauración documentada. Después siguen la observabilidad operativa, la política de limpieza de versiones y la automatización de entrega. El estado exacto y los riesgos vigentes se mantienen en [`docs/context/CURRENT.md`](docs/context/CURRENT.md).

## Documentación

- [Dirección de producto y decisiones pendientes](docs/product/shortlink-product-brief.md)
- [Estado actual y siguiente entrega](docs/context/CURRENT.md)
- [Arquitectura de origen único](docs/architecture/single-origin-cloudfront-gateway.md)
- [Entrega final del despliegue SSH](docs/context/handoffs/ssh-production-deployment/final-delivery.md)
- [Guía del frontend y Playwright](frontend/README.md)
- [Operación del despliegue de producción](deploy/production/README.md)
- [Licencia MIT](LICENSE)
