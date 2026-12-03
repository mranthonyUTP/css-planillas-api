# Trazabilidad de historias de usuario

Relaciona cada historia (HU) con su sprint, sus dependencias, lo que la implementa, cómo se verifica y en qué
commit entró. **Se actualiza en el mismo PR que cierra una HU.** La matriz cubre la base (Sprints 0 a 3), el
Sprint 7, el Sprint 8, el Sprint 9 y el Sprint 10 (rama `feat/sprint-9`).

Estados: **Hecha** (en `main` o en un PR abierto), **Backlog** (sin código).

## Matriz por sprint

| Sprint | HU | Tarea | Pts | Estado | Depende de | Implementación | Verificación | Commit |
|---|---|---|---|---|---|---|---|---|
| 0 | HU-01 | Errores frecuentes en planillas | 3 | Hecha | — | `docs/errores-frecuentes.md` | Reglas de `reglas.js` derivadas del documento | `f058a7b` |
| 0 | HU-02 | Pipeline de CI | 5 | Hecha | — | `.github/workflows/ci.yml`, `sonar-project.properties` | CI en cada PR; SonarQube bloquea el merge solo si `SONAR_TOKEN` está configurado (sin token el job avisa y sigue en verde) | `fe5e253` |
| 0 | HU-03 | Modelo de amenazas OWASP API Top 10 | 3 | Hecha | — | `docs/modelo-amenazas.md` | Cada control cita su prueba | `f058a7b` |
| 0 | HU-04 | Especificación OpenAPI | 5 | Hecha | — | `api/openapi.yaml` | Katalon importa el contrato | `48e428d` |
| 1 | HU-05 | Endpoint de pre-validación (dry-run) | 8 | Hecha | HU-04 | `POST /planillas/validar` (`app.js`, `validacion/lector.js`) | `api.test.js` (validación correcta y con errores) | `48e428d` |
| 1 | HU-06 | Reporte de errores por fila, campo y motivo | 5 | Hecha | HU-05 | Respuesta `{ fila, campo, valor, problema, solucion }`; `web/src/pages/Resultado.jsx` | `api.test.js`, `reglas.test.js` | `48e428d` |
| 1 | HU-07 | Autenticación OAuth2 por empresa | 8 | Hecha | — | `api/src/auth.js`, `POST /auth/login` | `api.test.js` (401 y aislamiento por RUC) | `48e428d` |
| 1 | HU-09 | Pruebas unitarias de las reglas | 5 | Hecha | HU-01 | `api/test/reglas.test.js`, `web/src/validacion/reglas.test.js` | `npm test` | `48e428d` |
| 1 | HU-10 | Despliegue automático a staging | 5 | Hecha | HU-02 | `deploy-staging.yml`, `render.yaml`, `api/scripts/smoke.js` | Pruebas de humo tras cada despliegue | `fe5e253` |
| 2 | HU-08 | Clave de idempotencia en los envíos | 5 | Hecha | HU-07 | Cabecera `Idempotency-Key`; `UNIQUE` en `store/esquema.sql` | `api.test.js` (envío idempotente y clave reutilizada) | `48e428d` |
| 2 | HU-11 | Log de auditoría por cada carga | 3 | Hecha | HU-07 | Tabla `cargas`, `GET /cargas` | `api.test.js` (historial por empresa) | `48e428d` |
| 2 | HU-12 | Endpoint de envío oficial | 8 | Hecha | HU-05, HU-06, HU-08, HU-11 | `POST /planillas/enviar` | `api.test.js` (envío, planilla con errores, validación ajena) | `48e428d` |
| 3 | HU-14 | Feature flags para las reglas | 5 | Hecha (rama `feat/hu-14-feature-flags`) | HU-01, HU-09 | `validacion/flags.js`, `REGLAS_DESACTIVADAS`, `GET /reglas` | `reglas.test.js` y `api.test.js` (bloque HU-14) | `c0b6d9b` |
| 3 | HU-15 | OWASP ZAP autenticado (pasivo y activo) | 3 | Hecha (rama `feat/sprint-9`) | HU-04, HU-10 | `docs/procedimiento-zap.md`; informes en `docs/evidencias/zap/` | ZAP 2.17 contra la API local: 11 rutas importadas del contrato, 0 alertas | — |
| 3 | HU-17 | Monitoreo y alertas | 5 | Hecha (rama `feat/hu-17-monitoreo`) | HU-10 | `metricas.js`, `alertas.js`, `GET /metricas`, `monitoreo.yml` | `api/test/monitoreo.test.js` | `10dae52` |
| 7 | HU-18 a HU-22 | Acceso por perfil, columnas SIPE, contraste con nómina, revisión del operador e historial de intentos | 21 | Hecha | — | `RevisionOperador.jsx`, `DetalleSerie.jsx`, `Contraste.jsx`, `revisarOperador` en la API | `operador.test.js` y `contraste.test.js` | `c6005ab`, `83a77d6` |
| 8 | HU-13 | Rate limiting por empresa (planificada en el Sprint 3) | 3 | Hecha | HU-07 | `crearLimitadorTasa` en `api/src/app.js` (`RATE_LIMIT_MAX`) | `api.test.js` (429 por RUC y otra empresa no bloqueada) | `87c5a48` |
| 8 | HU-23 | Motor de liquidación y cuotas CSS (Ley 462 por período y décimo) | 5 | Hecha | HU-05, HU-12 | `obtenerTasasCss`, `calcularCuotasTrabajador` y `calcularCuotasPlanilla` en `shared/planillas.js`; desglose dinámico en `Resultado.jsx` y `Resumen.jsx` | `shared/planillas.test.js` (tramos 2026/2027/2029 y décimo) | `e3d550d` |
| 8 | HU-24 | Reglas cruzadas y validación de pasaporte | 3 | Hecha | HU-01, HU-09 | `shared/planillas.js` y `shared/reglas.js` (usado por la API y el portal) | `shared/planillas.test.js`, `api/test/reglas.test.js` | `e3d550d` |
| 8 | HU-25 | Comprobante imprimible | 2 | Hecha | HU-12, HU-23 | `imprimirComprobante` en `Resumen.jsx` | Build Vite; impresión a validar en navegador | `e3d550d` |
| 8 | HU-26 | Filtros en bandeja del operador | 1 | Hecha | HU-11 | `Bandeja.jsx` (filtros por estado y búsqueda) | Pruebas manuales de UI y build Vite | `e3d550d` |
| 8 | HU-27 | Exportación de diferencias y liquidación en CSV | 1 | Hecha | HU-12 | `descargarDiferenciasCsv` en `Contraste.jsx`, `descargarLiquidacionCsv` en `Resultado.jsx` | `escaparCsv` neutraliza fórmulas; build Vite | `e3d550d` |
| 8 | HU-28 | Bitácora de revisiones | 2 | Hecha | HU-12 | `DetalleSerie.jsx` (bitácora de `revisionesInternas`) | Pruebas manuales de UI (devolución y autorización) | `e3d550d` |
| 9 | HU-29 | Contrato de integración publicado y verificado | 3 | Hecha (rama `feat/sprint-9`) | HU-04 | `api/openapi.yaml`, `api/test/contrato.test.js`, `api/scripts/cliente-integracion.js`, `docs/integracion.md` | `npm test` compara contrato y rutas montadas; cliente con salida 0 y 1 | pendiente |
| 9 | HU-30 | Guía de columnas y reglas activas antes de cargar | 2 | Hecha (rama `feat/sprint-9`) | HU-14 | `GuiaColumnas.jsx`; `GET /reglas` en `api/client.js` y `api/mock.js` | Navegador en modo simulado (cinco reglas activas) y build Vite | pendiente |
| 9 | HU-31 | Pre-chequeo del archivo al seleccionarlo | 3 | Hecha (rama `feat/sprint-9`) | HU-05 | `prechequeo.js`, `PrechequeoArchivo.jsx`, `Cargar.jsx` | `prechequeo.test.js` (5 pruebas) y navegador con SIPE y CSV incompleto | pendiente |
| 10 | HU-32 | Carga a prueba de reintentos (cierra DEF-S7-01) | 2 | Hecha (rama `feat/sprint-9`) | HU-08 | `Idempotency-Key` en `POST /planillas/validar`; unicidad por empresa en `memoria.js` y `postgres.js`; clave en `Cargar.jsx` y `client.js` | `api.test.js` (clave repetida, clave distinta y aislamiento entre empresas) | pendiente |
| 10 | HU-33 | Revisión de trabajadores por páginas de 50 | 2 | Hecha (rama `feat/sprint-9`) | HU-06 | `Resultado.jsx` (paginación con filtros y búsqueda) | Build Vite y navegador en modo simulado (página 2 con filtro) | pendiente |
| 10 | HU-34 | Listas largas con carga progresiva | 1 | Hecha (rama `feat/sprint-9`) | HU-11 | `Historial.jsx` y `Bandeja.jsx` («Ver más» de 20 en 20) | Navegador en modo simulado (20 a 25 y 20 a 21) | pendiente |
| 10 | HU-35 | Referencia de contraste reutilizable al corregir | 1 | Hecha (rama `feat/sprint-9`) | HU-18 | `Cargar.jsx` y `Sesion.jsx` (referencia por `serieId`) | Navegador en modo simulado: contraste sin volver a adjuntar | pendiente |
| 10 | HU-36 | Descarga del archivo depurado para SIPE | 3 | Hecha (rama `feat/sprint-9`) | HU-06, HU-27 | `web/src/exportar.js`; botón en `Resultado.jsx` sobre los registros sin observaciones | `exportar.test.js` (6 pruebas); navegador: CSV con 25 columnas y 200 filas del ejemplo SIPE | pendiente |
| 10 | HU-37 | Huella SHA-256 en el comprobante | 3 | Hecha (rama `feat/sprint-9`) | HU-25 | `shared/huella.js`; huella visible en `Resumen.jsx` y en el comprobante impreso | `huella.test.js` (4 pruebas con vectores conocidos); navegador: misma huella en pantalla y comprobante | pendiente |
| 10 | HU-38 | Comprobación con la planilla del período anterior | 3 | Hecha (rama `feat/sprint-9`) | HU-06 | `shared/periodo-anterior.js`; `GET /planillas/{id}/periodo-anterior`; sección en `Resultado.jsx` y espejo en `mock.js` | `periodo-anterior.test.js` (4 pruebas) y `api.test.js` (1 prueba); navegador: octubre y noviembre con 1 cambio, 1 alta y 1 baja | pendiente |
| 10 | HU-39 | Bitácora de auditoría de solo lectura para el Operador | 3 | Hecha (rama `feat/bitacora-usuarios`) | HU-07, HU-12 | `api/src/bitacora.js`; tabla `bitacora` con trigger que impide UPDATE, DELETE y TRUNCATE; `GET /bitacora`; `Bitacora.jsx` y espejo en `mock.js` | `bitacora-usuarios.test.js` (registro sin duplicar reintentos, filtros, solo Operador, aislamiento, sin rutas de escritura, trigger en PostgreSQL) | pendiente |
| 10 | HU-40 | Usuarios en base de datos con BCrypt y bloqueo por intentos | 3 | Hecha (rama `feat/bitacora-usuarios`) | HU-07, HU-13 | `api/src/usuarios.js`; tabla `usuarios`; login desde el store; 423 tras 3 fallos por 15 minutos; `npm run usuarios` (listar, crear, desbloquear) | `bitacora-usuarios.test.js` (hash BCrypt, bloqueo y desbloqueo, reinicio del contador, fallos simultáneos en PostgreSQL) | pendiente |

Puntos: 143 en total: 79 de la base (Sprints 0 a 3), 21 del Sprint 7, 14 puntos nuevos del Sprint 8, 8 del
Sprint 9 (HU-29, HU-30 y HU-31) y 21 del Sprint 10 (HU-32 a HU-40). Los 17 puntos del Sprint 8 incluyen
HU-13, que estaba planificada desde el Sprint 3. Hechas: 143 de 143 (HU-15 se ejecutó con el procedimiento
manual contra la API local porque el staging de Render no está desplegado). Pendientes: 0.
El Sprint 7 se agrupa en una fila porque su informe no desglosa puntos por historia.

## Cómo se correlacionan

```
HU-04 OpenAPI ──► HU-05 validar ──► HU-06 reporte ─┐
HU-07 auth ──┬──► HU-08 idempotencia ──────────────┼──► HU-12 envío
             └──► HU-11 auditoría ─────────────────┘
HU-01 errores ──► HU-09 pruebas unitarias ──► HU-14 feature flags
HU-02 CI ──► HU-10 staging ──► HU-17 monitoreo (smoke programado)
                          └──► HU-15 ZAP (con HU-04)
HU-07 auth ──► HU-13 rate limiting
HU-04 OpenAPI ──► HU-29 contrato verificado
```

- **HU-14 modifica lo que HU-01 documenta y HU-09 prueba.** Cada flag corresponde a una regla de
  `shared/reglas.js`. Si cambias una regla, actualiza `errores-frecuentes.md` y las pruebas de HU-09.
- **HU-17 reutiliza HU-10.** El workflow `monitoreo.yml` corre el mismo `npm run smoke` del despliegue,
  cada 15 minutos. Las métricas y alertas internas se suman a eso.
- **HU-29 publica y prueba el contrato.** `contrato.test.js` compara `openapi.yaml` con las rutas que monta
  Express; si agregas una ruta, actualiza el YAML en el mismo cambio. El envío vigente es
  `POST /planillas/{id}/enviar-operador`; `/planillas/enviar` ya no existe.
- **Las HU de Sprint 3 cierran huecos del modelo de amenazas (HU-03):** API4 (HU-13), API8 (HU-15, HU-17) y API9 (HU-17).
- **HU-36 reutiliza el trabajador normalizado.** Exporta las 25 columnas SIPE desde `trabajadores` sin tocar el
  motor de reglas y excluye los registros con observaciones.
- **HU-37 firma los datos validados, no el archivo físico.** La huella se calcula sobre empresa, período, tipo y
  las 25 columnas de cada trabajador; el mismo valor aparece en pantalla y en el comprobante impreso.
- **HU-38 compara series, no archivos sueltos.** Usa la última planilla cargada del período inmediatamente
  anterior de la misma empresa y tipo, y compara los intentos con `compararIntentos`; si no hay período anterior
  devuelve `disponible: false` en lugar de declarar coincidencias.

## Endpoints y variables por HU

| HU | Endpoints | Variables de entorno |
|---|---|---|
| HU-05, HU-06 | `POST /planillas/validar` | `MAX_FILE_MB` |
| HU-07 | `POST /auth/login` | `AUTH_MODE`, `JWT_SECRET`, `JWT_TTL`, `OIDC_ISSUER`, `OIDC_AUDIENCE` |
| HU-08, HU-12 | `POST /planillas/{id}/enviar-operador` (el contrato ya no publica `/planillas/enviar`) | — |
| HU-10 | `GET /salud` | `STAGING_API_URL` (GitHub), `RENDER_DEPLOY_HOOK_URL` (secreto) |
| HU-11 | `GET /cargas` | `DATABASE_URL` |
| HU-14 | `GET /reglas` | `REGLAS_DESACTIVADAS` |
| HU-17 | `GET /metricas` | `METRICS_TOKEN`, `ALERTA_TASA_ERROR`, `ALERTA_LATENCIA_MS`, `ALERTA_MIN_SOLICITUDES`, `ALERTA_WEBHOOK_URL` |
| HU-29 | `GET /salud`, `GET /reglas`, `POST /auth/login`, `POST /planillas/validar`, `GET /planillas`, `GET /planillas/{id}`, `GET /cargas` | `API_URL` (cliente de ejemplo) |
| HU-36, HU-37 | Sin endpoints nuevos: descarga y huella se calculan en el portal sobre el intento guardado | — |
| HU-38 | `GET /planillas/{id}/periodo-anterior` | — |
| HU-39 | `GET /bitacora` (solo Operador, solo lectura) | `DATABASE_URL` |
| HU-40 | `POST /auth/login` (usuarios de la tabla `usuarios`, 423 `cuenta_bloqueada`) | `DEMO_PASSWORD` (contraseña inicial de las cuentas sembradas), `DATABASE_URL` |

## Regla para mantenerla

1. Una HU = una rama = un PR, con el ID en el título y en los commits (`HU-14`).
2. En ese PR: marca la fila de la HU como Hecha, agrega el commit y los archivos de implementación y pruebas.
3. Si la HU toca el contrato, actualiza `api/openapi.yaml`; si toca una amenaza, `docs/modelo-amenazas.md`.
4. Los comentarios del código que implementan una HU citan su ID, para poder buscar con `grep -rn "HU-14"`.
