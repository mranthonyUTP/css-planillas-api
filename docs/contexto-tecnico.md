# Contexto técnico del proyecto

Proyecto académico (UTP, Panamá). Es un portal web y una API para que los empleadores **validen su planilla de
seguridad social antes de enviarla** a la Caja de Seguro Social (CSS). Hoy no existe una API pública de
validación previa: Mi Caja Digital permite pagar, no pre-validar.

Esto es un **prototipo académico**, no un sistema oficial, y no usa el logo real de la CSS. El pie de página lo
indica. La franja superior "No es un sitio oficial del Estado" se quitó a pedido del equipo para la presentación.

El portal no tiene botones de datos de prueba: las credenciales están en el README y los archivos de ejemplo de
`web/public/ejemplos/` se descargan desde la pantalla de carga y se suben a mano.

## Estructura del repositorio

```
/web    Frontend: React + Vite + React Router (JavaScript, sin TypeScript)
/api    Backend: Node.js + Express 5. Contrato en api/openapi.yaml (HU-04)
/docs   trazabilidad.md (HU -> sprint -> código -> pruebas), errores-frecuentes.md (HU-01), modelo-amenazas.md
        (HU-03), backlog de los Sprints 9 y 10, y las carpetas evidencias/, seguridad/ y tutorial/. Índice en docs/README.md
/.github/workflows  ci.yml (HU-02, SonarQube) y deploy-staging.yml (HU-10, Render + pruebas de humo)
docker-compose.yml  PostgreSQL + API para desarrollo local
render.yaml         Infraestructura de staging (Render Blueprint)
```

## Comandos

```
# API + PostgreSQL
docker compose up --build            # API en http://localhost:3000
cd api && npm test                   # pruebas (memoria; con TEST_DATABASE_URL también PostgreSQL)
cd api && npm run dev                # API sin Docker, almacenamiento en memoria
cd api && BASE_URL=... npm run smoke # pruebas de humo contra un ambiente

# Portal
cd web && npm run dev                                   # modo simulado (sin API)
cd web && VITE_API_URL=http://localhost:3000 npm run dev  # contra la API real
cd web && npm test && npm run build
```

En `AUTH_MODE=local` (por defecto) cualquier RUC, usuario y contraseña no vacíos inician sesión, y cada token
solo ve los datos de su RUC. Con `AUTH_MODE=oidc` + `OIDC_ISSUER` la API valida tokens de Keycloak por JWKS.

## Estado de la API

- Variables de entorno en `api/.env.example`. Sin `DATABASE_URL` usa almacenamiento en memoria.
- Esquema SQL en `api/src/store/esquema.sql` (se aplica al iniciar). Idempotencia garantizada por restricciones
  `UNIQUE (empresa_ruc, idempotency_key)` y `UNIQUE (validacion_id)`.
- Las reglas viven en `api/src/validacion/reglas.js`. `web/src/validacion/reglas.js` es una copia para el modo
  simulado: **si cambias una regla, cambia ambas**.
- HU-14: `REGLAS_DESACTIVADAS=codigo_ocupacion,...` apaga reglas por columna (ids en `IDS_REGLAS`). Solo afecta a la API; el modo simulado del portal no tiene flags.
- HU-17: `src/metricas.js` (contadores en memoria), `src/alertas.js` (umbrales `ALERTA_*`, webhook opcional) y `monitoreo.yml` (pruebas de humo cada 15 min).
- Pruebas: `node --test` con `fetch` nativo contra la app levantada en un puerto libre (sin Supertest).

## Tecnologías definidas

Herramientas obligatorias del curso:

| Herramienta | Uso | HU |
|---|---|---|
| JavaScript (Node.js + React) | API y portal | Todas |
| SonarQube | Calidad, bugs y cobertura; bloquea el merge si no pasa | HU-02, HU-09 |
| Katalon Studio | Pruebas de la API (importando el OpenAPI) y pruebas de punta a punta de la UI | HU-05, HU-06, HU-10, HU-12 |
| OWASP ZAP | Escaneo de seguridad de la API en staging | HU-03, HU-15 |

**Decisión:** Aircrack-ng se reemplazó por OWASP ZAP. Aircrack-ng audita redes Wi-Fi; el riesgo del proyecto
está en la API web, y ZAP la prueba contra el OWASP API Top 10.

Complementarias: GitHub Actions (CI/CD), Express, Ajv (JSON Schema), exceljs, csv-parse, multer, PostgreSQL,
Keycloak (OAuth2), Pino (logs), `node --test` (pruebas unitarias, en lugar de Jest), Docker, Render o Railway
(staging). **No usar Jest ni Supertest**: Katalon cubre las pruebas de API y `node --test` las unitarias.

## Historias de usuario (137 pts, Sprints 0 a 10)

El proyecto cubrió los Sprints 0 a 10 con 137 puntos. El histórico por historia (HU → sprint → código →
pruebas) está en `docs/trazabilidad.md`; el detalle del último sprint, en `docs/sprint10-backlog.md`.

Estado al cierre: Sprints 0 a 10 implementados. HU-15 (ZAP) se planificó en el Sprint 3 y se ejecutó en el
Sprint 9. Las reglas de validación siguen siendo de ejemplo y deben confirmarse contra la normativa vigente de
la CSS (HU-01).

## Contrato de API (implementado; detalle en api/openapi.yaml)

| Método y ruta | Uso | HU |
|---|---|---|
| `POST /auth/login` | Devuelve un token (en producción, flujo OAuth2 con Keycloak) | HU-07 |
| `POST /planillas/validar` | Pre-validación sin registrar. `multipart/form-data`: `archivo`, `periodo`, `tipo` | HU-05, HU-06 |
| `POST /planillas/enviar` | Envío oficial de una validación exitosa. Cabecera `Idempotency-Key` | HU-08, HU-12 |
| `GET /cargas` | Historial de cargas de la empresa | HU-11 |
| `GET /reglas` | Estado de los feature flags de las reglas | HU-14 |
| `GET /salud` | Estado del servicio (pruebas de humo) | HU-10 |
| `GET /metricas` | Métricas Prometheus; exige `METRICS_TOKEN` (404 si no está definido) | HU-17 |

Formato de error de validación: `{ fila, campo, valor, problema, solucion }`. Errores de la API: `{ mensaje, codigo }`.
El cliente está en `web/src/api/`. Con `VITE_API_URL` vacío usa el mock (`mock.js`); con una URL usa la API real.

## Reglas de validación del mock (base para HU-01 y HU-09)

Columnas obligatorias: `cedula`, `nombre`, `salario`, `dias_laborados`, `codigo_ocupacion`.
- Cédula con formato panameño (ej. `8-123-456`, `PE-12-345`, `E-8-12345`).
- Salario obligatorio, numérico y mayor que 0, sin símbolo de moneda.
- Días laborados entero entre 0 y los días del período (28, 29, 30 o 31).
- Código de ocupación dentro del catálogo (el mock usa un catálogo de ejemplo).

Estas reglas son de ejemplo y deben confirmarse contra la normativa vigente de la CSS en HU-01.

## Diseño

Seis pantallas: 1 Inicio de sesión, 2 Cargar planilla, 3 Resultado (errores), 4 Confirmar envío, 5 Comprobante,
6 Historial. Estilo institucional: simple, lenguaje claro, pasos numerados.

- Colores: azul marino `#0B2E59` (encabezado), azul acción `#0B4F9C`, acento dorado `#F2B632`, fondo `#F4F6F9`,
  texto `#1B2430`, texto secundario `#4A5565`, éxito `#1E6B3A`, error `#A4262C`.
- Tipografía: Public Sans (texto) e IBM Plex Mono (IDs y números de confirmación), servidas desde `@fontsource`.
- Accesibilidad: controles reales (`button`, `a`, `label`), objetivos táctiles de al menos 44 px, contraste AA.
- Los tokens viven en `web/src/styles.css`.

## Convenciones

- Interfaz y mensajes en español de Panamá; moneda B/.
- Commits en español, en modo imperativo y cortos.
- Una historia de usuario es una sola tarea; referenciar su ID (`HU-05`) en commits y PRs.
- Al cerrar una HU, actualizar su fila en `docs/trazabilidad.md` en el mismo PR.
