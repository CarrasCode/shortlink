# ShortLink

Acorte una URL sin crear una cuenta o gestione enlaces, alias y analíticas desde una cuenta verificada.

[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](backend/pom.xml)
[![Spring Boot 3.5.9](https://img.shields.io/badge/Spring_Boot-3.5.9-6DB33F?logo=springboot&logoColor=white)](backend/pom.xml)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](frontend/package.json)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-2F855A)](LICENSE)

**Español** | [English](README.en.md) · [Aplicación](https://curtu.link/) · [Repositorio](https://github.com/CarrasCode/shortlink)

Las capacidades descritas aquí se verificaron en el commit `3958651`. La aplicación pública puede ejecutar otra revisión; este documento no identifica qué commit está desplegado.

## Qué puede hacer

- **Crear y abrir enlaces.** La creación puede ser anónima o autenticada. Los enlaces vencen a los 30 días si no se elige otra opción.
- **Configurar enlaces como titular verificado.** Una cuenta verificada puede definir un alias personalizado y elegir 1, 7, 30 o 90 días, o un enlace permanente. El alias y el vencimiento quedan fijados al crear el enlace.
- **Administrar enlaces privados.** El panel permite crear enlaces, buscar por alias, código o destino, filtrar activos, vencidos o todos, y recorrer resultados con cursores firmados. La eliminación es lógica y admite restauración durante 30 días.
- **Consultar analíticas propias.** El panel muestra totales globales y por enlace, evolución diaria, histórico acumulado y clasificación de bots. Si la consulta de país está habilitada, presenta los cinco países principales y agrupa el resto como `Other`; los casos sin país aparecen como `Unknown`.
- **Usar la extensión de Chromium.** La extensión Manifest V3 acorta enlaces HTTP(S) o URL seleccionadas desde el menú contextual, copia el resultado y muestra una notificación. No usa cookies, omite credenciales y no necesita instalar dependencias para probarse o empaquetarse localmente. No se documenta su distribución mediante Chrome Web Store.

## Cuenta, seguridad y privacidad

El flujo de identidad incluye registro, verificación de correo, inicio de sesión y recuperación de cuenta. La sesión usa JWT en cookies `HttpOnly`, rotación de refresh tokens, detección de reutilización, revocación y una comprobación CSRF de cookie y cabecera para las operaciones con estado.

Las analíticas solo se generan para enlaces asociados a una cuenta. Durante una redirección, la IP y el `User-Agent` se procesan de forma transitoria para resolver el país opcional y clasificar bots; los agregados persistidos no contienen esos valores sin procesar. Los límites de creación guardan una identidad de IP seudonimizada mediante HMAC, no la IP original.

La [política de privacidad de la aplicación](https://curtu.link/app/privacidad) explica el tratamiento de datos de la extensión y del servicio público.

## Capacidades opcionales

| Integración            | Estado en `3958651`                                                                                                                                                       | Valor predeterminado                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Consulta de país       | Implementada con una base local GeoLite2 y una lista explícita de pares Caddy de confianza. Requiere configuración y una MMDB fuera de Git.                               | `ANALYTICS_COUNTRY_ENABLED=false`                                                        |
| Reputación de destinos | Revisión asíncrona con estados visibles para el titular: `PENDING`, `REVIEWED` y `BLOCKED`. Los modos `observe` y `enforce` requieren una clave de Google Web Risk.       | `SHORTLINK_REPUTATION_MODE=disabled`; no consulta al proveedor ni bloquea redirecciones. |
| Correo                 | Registro y recuperación admiten entrega SMTP. La configuración de ejemplo incluye valores para Resend, pero cualquier envío requiere credenciales y un remitente válidos. | `IDENTITY_EMAIL_MODE=log`; no envía correo.                                              |

Redis, Kafka y OpenAPI no forman parte de esta revisión.

## Arquitectura y repositorio

ShortLink es un monolito modular organizado por funcionalidad. Spring Boot concentra las reglas de identidad, enlaces, analíticas y reputación; PostgreSQL es la fuente de verdad. Angular consume la API y sirve los recorridos públicos y privados.

```mermaid
flowchart LR
    user["Navegador o extensión"] --> edge["Caddy<br/>TLS y mismo origen"]
    edge --> ui["Angular"]
    edge --> api["Spring Boot"]
    api --> db[("PostgreSQL")]
    api -. "opcional" .-> geo["GeoLite2 local"]
    api -. "opcional" .-> risk["Google Web Risk"]
    api -. "opcional" .-> smtp["Proveedor SMTP"]
```

| Ruta                                       | Contenido                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| [`backend/`](backend/)                     | Java 21, Spring Boot, módulos de negocio, Flyway y pruebas               |
| [`frontend/`](frontend/)                   | Angular, Vitest y recorridos E2E con Playwright                          |
| [`extension/`](extension/)                 | Extensión Chromium Manifest V3, pruebas, validación y empaquetado        |
| [`deploy/production/`](deploy/production/) | Compose de producción, validación de secretos, despliegue SSH y rollback |
| [`harness/`](harness/)                     | Pruebas acotadas de límites de infraestructura                           |
| [`docs/`](docs/)                           | Dirección de producto y decisiones de arquitectura                       |

## Inicio local

Requisitos: Docker con Compose, Java 21 y Node.js `24.19.0`, fijado en [`frontend/.node-version`](frontend/.node-version).

1. Cree la configuración local sin sobrescribir un archivo existente:

   ```bash
   test -e .env.local || cp .env.example .env.local
   ```

2. Complete en `.env.local` estos valores antes de iniciar el backend:

   | Variable                                            | Formato requerido                                        |
   | --------------------------------------------------- | -------------------------------------------------------- |
   | `SHORTLINK_CURSOR_SECRET`                           | Valor no vacío; use 64 caracteres hexadecimales          |
   | `SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET` | Al menos 32 bytes UTF-8; use 64 caracteres hexadecimales |
   | `SHORTLINK_PUBLIC_ORIGIN`                           | `http://localhost:4200` para el recorrido local          |

   Genere dos asignaciones independientes con el Node.js requerido por el proyecto y sustituya las líneas vacías correspondientes en `.env.local`:

   ```bash
   node -e 'const { randomBytes } = require("node:crypto"); for (const name of ["SHORTLINK_CURSOR_SECRET", "SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET"]) console.log(name + "=" + randomBytes(32).toString("hex"));'
   ```

   Cada valor generado tiene 64 caracteres hexadecimales en minúscula y 64 bytes UTF-8. Como el paso siguiente carga `.env.local` como código de shell, cada valor debe ser una asignación segura de una sola línea. No incluya espacios, comillas, `#`, acentos graves, sustitución de comandos (`$()`), expansión de variables (`${...}`) ni otros metacaracteres del shell. Los contratos de validación están en [`application.yml`](backend/src/main/resources/application.yml) y [`validate-secrets.sh`](deploy/production/validate-secrets.sh); no añada `.env.local` a Git.

3. Cargue la configuración, genere un par RSA efímero compatible con el backend e inicie PostgreSQL y Spring Boot:

   ```bash
   set -a
   . ./.env.local
   set +a
   eval "$(node frontend/e2e/support/provision-jwt.mjs)"
   docker compose --env-file .env.local up -d --wait postgres
   (cd backend && ./mvnw spring-boot:run)
   ```

   El generador emite la clave privada RSA en Base64 PKCS#8, la pública en Base64 X.509/SPKI y desactiva las cookies seguras solo para esa sesión local. Para claves persistentes o de producción, respete el mismo formato y siga el contrato protegido de [`deploy/production/`](deploy/production/README.md).

4. En otra terminal, inicie Angular:

   ```bash
   (cd frontend && npm ci && npm start)
   ```

La aplicación queda disponible en `http://localhost:4200/`. El recorrido E2E ofrece una alternativa aislada que crea sus propias claves, puertos y base de datos; consulte la [guía del frontend](frontend/README.md).

## Verificación

### Backend y Compose

```bash
docker compose config --quiet
docker compose up -d --wait postgres
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
```

El `pom.xml` no configura Maven Failsafe y Surefire no selecciona por defecto las clases terminadas en `*IT`. `test` y `verify` ejecutan la selección normal de pruebas Maven, pero no esas clases de integración. Para incluirlas de forma explícita, con Docker disponible:

```bash
(cd backend && ./mvnw -Dtest='*IT' test)
```

### Frontend y navegador

```bash
(cd frontend && npm ci)
(cd frontend && npm test -- --watch=false)
(cd frontend && npm run build)
(cd frontend && npm run e2e:install)
(cd frontend && npm run e2e)
```

El recorrido E2E requiere Docker, Docker Compose, Java 21 y la versión de Node.js del repositorio.

### Extensión

No ejecute `npm install` ni `npm ci` en `extension/`; no tiene dependencias externas.

```bash
(cd extension && npm test)
(cd extension && npm run validate)
(cd extension && npm run package)
```

El empaquetado crea un archivo de carga determinista en `extension/dist/`.

### Pruebas operativas

```bash
bash -n deploy/production/deploy.sh deploy/production/remote-deployment.sh deploy/production/test-deployment-workflow.sh deploy/production/test-support/docker deploy/production/test-support/sync
bash deploy/production/test-runtime-contract.sh
bash deploy/production/test-deployment-workflow.sh
```

En `3958651`, los workflows de GitHub ejecutan `./mvnw verify`, las pruebas y el build del frontend, y el recorrido Playwright full stack. No ejecutan por separado las clases `*IT`, las comprobaciones de la extensión ni los bancos de prueba de despliegue.

## Contrato de despliegue

El repositorio puede desplegar únicamente un `HEAD` limpio y confirmado. Conserva el archivo fuente y las imágenes identificadas por contenido, los vincula a un manifiesto de versión y valida secretos e imágenes antes de activar la aplicación. Como puerta previa, crea un backup PostgreSQL con modo `0600`, comprueba su contenido y lo restaura en una base aislada.

El rollback cambia la aplicación a las imágenes retenidas del manifiesto anterior. No revierte datos ni migraciones de Flyway. Los backups permanecen sin cifrar en el mismo VPS; no constituyen recuperación ante desastres. El repositorio tampoco aporta evidencia de alta disponibilidad, backup externo, retención automática o monitorización completa. Este contrato describe comportamiento implementado y probado en el repositorio, no demuestra que `3958651` sea la revisión activa de la aplicación pública.

Consulte la [guía de despliegue](deploy/production/README.md) para conocer precondiciones, estados inciertos y límites de recuperación.

## Documentación

- [Dirección de producto y decisiones pendientes](docs/product/shortlink-product-brief.md)
- [Arquitectura del gateway de producción](docs/architecture/production-edge-gateway.md)
- [Guía del frontend y Playwright](frontend/README.md)
- [Operación del despliegue de producción](deploy/production/README.md)
- [Licencia MIT](LICENSE)
