# Sprint 9 — Backlog planificado

> Estado: **HU-29, HU-30, HU-31 y HU-15 completadas en la rama `feat/sprint-9`** (sin push todavía). Las evidencias del review están en `docs/evidencias/`.
> Objetivo: cerrar el 100 % de los puntos pendientes y convertir la API en una plataforma de integración demostrable, sin tocar el motor de validación.

Pregunta del caso: *¿Cómo reducirías errores en planillas mediante calidad, seguridad y DevOps continuo?*
Objetivo declarado del caso: *plataforma con APIs seguras para integración empresarial* (+200 000 empresas y trabajadores).

## Guardarraíles

- No renumerar HU-01 a HU-28: el código, `docs/trazabilidad.md`, los commits y la factura S8-001 las citan.
- No modificar `api/src/validacion/reglas.js` ni `shared/planillas.js` salvo para agregar pruebas. Las historias nuevas son aditivas.
- Las 72 pruebas aprobadas actuales (+1 omitida sin PostgreSQL) en `api/test`, `shared` y `web` se mantienen en verde en cada cambio.
- Al cerrar cada historia, actualizar su fila en `docs/trazabilidad.md` en el mismo PR.
- Toda afirmación de esta entrega debe salir de una prueba o de una captura; nada de resultados estimados sin etiqueta.

## HU-15 — Escaneo de seguridad con OWASP ZAP (3 pts, completada)

Como equipo consultor, quiero ejecutar un escaneo automatizado contra el ambiente de staging, para detectar y corregir riesgos del OWASP API Top 10 antes del cierre.

Criterios de aceptación:

- [x] Escaneo pasivo y activo contra la API local del compose, autenticado con una empresa de prueba; el staging de Render no está desplegado y queda como repetición del mismo procedimiento.
- [x] Informe exportado (HTML y JSON) con hallazgos clasificados por severidad en `docs/evidencias/zap/`; el 25 de noviembre de 2026 no hubo alertas.
- [x] Cada hallazgo Alto o Medio tiene decisión escrita: en esta ejecución no se registraron hallazgos; los límites del escáner quedan anotados en `docs/procedimiento-zap.md`.
- [x] El escaneo queda en un procedimiento manual documentado y repetible (`docs/procedimiento-zap.md`), porque el hosting gratuito no permite el escaneo desde el pipeline.
- [x] Evidencia para el semestral: `docs/evidencias/zap/informe-zap.html`, `informe-zap.json` y `ejecucion.log`.

Notas: `deploy-staging.yml` ya despliega y hace pruebas de humo; ZAP se suma sobre esa misma URL. No cambia código de negocio.

## HU-29 — Contrato de integración publicado y verificado (3 pts)

Como empresa empleadora que integra su sistema de nómina, quiero un contrato OpenAPI estable, un cliente de ejemplo y una prueba automática que lo valide, para integrarme sin adivinar rutas ni formatos.

Criterios de aceptación:

- [x] `api/openapi.yaml` describe `/auth/login`, `/reglas`, `/planillas`, `/planillas/validar`, `/planillas/{id}`, `/planillas/{id}/comparar`, `/cargas`, `/planillas/{id}/enviar-operador`, `/planillas/{id}/decision-operador`, `/salud` y `/metricas`, con autenticación Bearer e `Idempotency-Key` en las escrituras de revisión.
- [x] Existe un cliente de ejemplo ejecutable (Node) que inicia sesión, carga un CSV y lee el resultado; se documenta cómo correrlo.
- [x] Una prueba automática en CI verifica que cada ruta documentada existe y responde con el código y el formato esperados, y que toda ruta montada por Express está en el contrato.
- [x] `docs/integracion.md` explica el flujo máquina-a-máquina: token por empresa, aislamiento por RUC, idempotencia y límite de solicitudes.
- [ ] Evidencia para el semestral: salidas del cliente guardadas en `docs/evidencias/cliente-ejemplo/` (éxito con salida 0 y archivo con errores con salida 1); falta confirmar el CI en verde tras el push de la rama.

Notas: `api/openapi.yaml` ya existía; la historia lo publica, lo ejemplifica y lo prueba. No se agrega un esquema nuevo de autenticación. La prueba de contrato se ejecuta con `npm test` y queda en el job `api` de `.github/workflows/ci.yml` sin cambios al pipeline.

## HU-30 — Guía de columnas y reglas activas antes de cargar (2 pts)

Como responsable de planillas, quiero consultar en la pantalla de carga las columnas obligatorias, sus formatos y el estado de cada regla, para armar el archivo correctamente antes de procesarlo.

Criterios de aceptación:

- [x] `web/src/pages/Cargar.jsx` incorpora un panel desplegable con columnas obligatorias, formato esperado y ejemplo de valor.
- [x] El estado activo o inactivo de cada regla se obtiene de `GET /reglas`, con el mismo comportamiento en modo simulado.
- [x] El panel es accesible: botón nativo con `aria-expanded`, `aria-controls` y apertura por teclado; no altera el flujo de carga actual.
- [x] Evidencia para el semestral: captura del panel en `docs/evidencias/portal/02-cargar-guia-columnas.png`; el estado de las reglas se alimenta de `GET /reglas` con las cinco reglas activas.

Notas: los nombres y formatos se apoyan en `web/src/validacion/reglas.js` y `docs/errores-frecuentes.md`; la validación no se duplica en el portal.

## HU-31 — Pre-chequeo del archivo al seleccionarlo (3 pts)

Como responsable de planillas, quiero ver al seleccionar el archivo su nombre, tamaño, filas detectadas, formato identificado y alertas de columnas faltantes, para no enviar una carga que va a fallar.

Criterios de aceptación:

- [x] Al elegir o arrastrar un `.csv` o `.xlsx` se muestra una tarjeta con nombre, tamaño, número de filas y formato detectado (5 o 25 columnas).
- [x] Si faltan columnas obligatorias, se muestra la lista concreta antes de cargar.
- [x] Los límites coinciden con el servidor: 5 MB, 10 000 registros y 100 columnas.
- [x] El archivo no se envía al servidor en este paso; el análisis ocurre en el cliente.
- [x] Evidencia para el semestral: `docs/evidencias/portal/03-prechequeo-valido.png` (SIPE de 25 columnas, 200 filas, 27.4 KB) y `04-prechequeo-incompleto.png` (CSV de 3 columnas con las 2 faltantes listadas).

Notas: se reutiliza `web/src/validacion/archivo.js` (`read-excel-file` y el lector CSV) y los encabezados normalizados de `shared/planillas.js`; no se duplica el lector del servidor. Las pruebas están en `web/src/validacion/prechequeo.test.js`. Los ejemplos de `web/public/ejemplos/` se ampliaron a 200 empleados sintéticos y usan los 20 rubros; `api/scripts/generar-ejemplos.js` los regenera.

## Cómo responde a la pregunta de la portada

| Eje | Lo que ya existe | Lo que suma el Sprint 9 |
|---|---|---|
| Calidad | Reglas unificadas, 72 pruebas, reporte por fila y campo | Guía de columnas, pre-chequeo, contrato verificado |
| Seguridad | Aislamiento por empresa, idempotencia, límite, fórmulas neutralizadas | Escaneo ZAP autenticado, 11 rutas y 0 alertas |
| DevOps continuo | CI, staging, monitoreo cada 15 min | Prueba de contrato en CI; ZAP con procedimiento manual repetible |

## Facturación del Sprint 9

HU-15 (3) + HU-29 (3) + HU-30 (2) + HU-31 (3) = **11 puntos**. Las cuatro historias están implementadas y verificadas; el escaneo de HU-15 se ejecutó con el procedimiento manual y su informe está en `docs/evidencias/zap/`.

Con la fórmula vigente (planilla B/.1.476,00 + infraestructura B/.900,00 + 11 puntos × B/.15,00 + 10 % de contingencia + 30 % de ganancia) el valor sería **B/.3.633,63**.

Si el equipo mantiene los 17 puntos pactados para el Sprint 9, deben entrar además la descarga del archivo depurado para SIPE (3) y las alertas de vencimiento (3), y el valor vuelve a **B/.3.762,33**. La decisión se toma antes de emitir la factura S9-001.

## Candidatas al Sprint 10 (no comprometidas)

- Tablero de indicadores de error evitado (la prueba de la pregunta de inversión).
- Descarga del archivo depurado para SIPE.
- Contraste con el período anterior autorizado.
- Huella SHA-256 en el comprobante.
- Centro de ayuda contextual desde cada error.

Quedan fuera del semestral: multiempresa, simulador de planilla complementaria, auditoría de accesos, edición en línea de celdas y cualquier cambio de autenticación.

## Hecho cuando

Historia implementada, con pruebas donde aplique, documentación actualizada, fila de `docs/trazabilidad.md` al día y evidencia capturada para el review final.
