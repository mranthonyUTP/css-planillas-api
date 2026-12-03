# Documentación del proyecto

Índice de la documentación del Portal de Planillas CSS (Caso 7). El código está en `api/` y `web/`; el
contrato de la API, en `api/openapi.yaml`.

## Documentación principal

| Documento | Contenido |
|---|---|
| [contexto-tecnico.md](contexto-tecnico.md) | Visión general: estructura, comandos, estado de la API, herramientas, reglas y diseño. |
| [trazabilidad.md](trazabilidad.md) | Historia de usuario → sprint → código → pruebas, con el estado de cada HU. |
| [sprint10-backlog.md](sprint10-backlog.md) | Backlog del Sprint 10 (HU-32 a HU-40, 21 puntos): criterios de aceptación y evidencias. |
| [base-de-datos.md](base-de-datos.md) | HU-39 y HU-40: crear la base PostgreSQL paso a paso, administrar usuarios y consultar la bitácora. |
| [sprint9-backlog.md](sprint9-backlog.md) | Backlog del Sprint 9 (HU-29 a HU-31): criterios de aceptación y evidencias. |
| [integracion.md](integracion.md) | Flujo de integración con la API, autenticación, errores y cliente de ejemplo. |
| [errores-frecuentes.md](errores-frecuentes.md) | HU-01: errores de planilla priorizados y su regla de validación. |
| [modelo-amenazas.md](modelo-amenazas.md) | HU-03: amenazas OWASP API Security Top 10 y controles implementados. |
| [procedimiento-zap.md](procedimiento-zap.md) | HU-15: procedimiento repetible de escaneo con OWASP ZAP. |
| [contexto-inicial.md](contexto-inicial.md) | Contexto inicial e investigación pública sobre Mi Caja Digital (histórico). |

## Carpetas

| Carpeta | Contenido |
|---|---|
| [evidencias/](evidencias/README.md) | Capturas del portal, salidas del cliente de integración e informes de ZAP. |
| [seguridad/](seguridad/README.md) | Kit de pruebas de seguridad: proyecto Katalon, scripts y planes de ZAP. |
| [tutorial/](tutorial/tutorial.html) | Tutorial interactivo del proyecto en un solo archivo HTML. |

## Convenciones

- Una historia de usuario es una sola tarea; su ID (`HU-05`) acompaña commits, PRs y este directorio.
- Al cerrar una HU se actualiza `docs/trazabilidad.md` en el mismo PR.
- El estado de las cifras del último sprint se mantiene en `docs/sprint10-backlog.md`.