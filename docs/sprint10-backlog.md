# Sprint 10 — Backlog planificado

> Estado: **HU-32 a HU-40 implementadas y verificadas en el árbol de trabajo.** Pruebas del 29 nov 2026: `api` + `shared` 70 en verde y 1 omitida (PostgreSQL), `web` 21/21, compilación de Vite correcta y recorrido en el navegador en modo simulado (paginación 2 de 4, «Ver más» de 20 a 25 y de 20 a 21, referencia recuperada y quitada, CSV SIPE con 25 columnas y 200 filas, huella SHA-256 idéntica en pantalla y comprobante, y comprobación contra el período anterior con 1 cambio, 1 alta y 1 baja). Pendiente: suite con PostgreSQL (la instancia local rechazó las credenciales de CI), capturas guardadas para el semestral y marcar los criterios.
> Objetivo: pulir la app en los puntos donde el producto ya promete más de lo que la interfaz entrega: reintentos de carga sin duplicados, listas largas navegables, referencia de contraste reutilizable, entrega depurada compatible con la SIPE y una huella de integridad en el comprobante.

Pregunta del caso: *¿Cómo reducirías errores en planillas mediante calidad, seguridad y DevOps continuo?*

## Guardarraíles

- No renumerar HU-01 a HU-35: el código, `docs/trazabilidad.md`, los commits, el backlog del Sprint 9 y las facturas emitidas las citan. HU-36, HU-37 y HU-38 se agregan al final.
- No modificar `api/src/validacion/reglas.js` ni `shared/planillas.js` salvo para agregar pruebas. Las historias de este sprint no cambian reglas de negocio.
- Las pruebas existentes de `api`, `shared` y `web` se mantienen en verde en cada cambio.
- Al cerrar cada historia, actualizar su fila en `docs/trazabilidad.md` en el mismo commit.
- Toda afirmación de la entrega debe salir de una prueba o de una captura; nada de resultados estimados sin etiqueta.
- El Review Final presenta los sprints como S1 a S10 (S0 pasa a S1, la base a S2–S4, S5–S6 es el caso Registro de naves y S7–S10 conservan su número). Las HU no cambian de identificador.

## HU-32 — Carga a prueba de reintentos (2 pts)

> Estado: implementada en el árbol de trabajo con pruebas escritas; falta ejecutar `npm test` y capturar la evidencia antes de marcar los criterios.

Como elaborador de planillas, quiero que reenviar una carga no cree un intento duplicado, para no ensuciar el historial cuando se corta la conexión.

Contexto: es el defecto abierto del Sprint 7 (DEF-S7-01). `POST /planillas/validar` no lee la cabecera `Idempotency-Key`; la clave solo se usa hoy en las revisiones del operador. El portal ya distingue el caso `sin_conexion`.

Criterios de aceptación:

- [ ] Al iniciar una carga, el portal genera una clave y la envía en la cabecera `Idempotency-Key` de `POST /planillas/validar`.
- [ ] La clave se mantiene en los reintentos mientras no cambien archivo, período, tipo y serie; se descarta al completar con éxito o al cambiar el archivo.
- [ ] La API registra la clave con unicidad por empresa `(empresa_ruc, clave)` antes de crear la serie, de modo que el reintento de una primera carga (sin `serieId`) no cree una serie nueva.
- [ ] El registro de la clave apunta a `serieId` e `intentoId`, y una clave repetida devuelve el mismo JSON del intento original, no una respuesta vacía.
- [ ] El comportamiento es idéntico en los dos stores: memoria (`memoria.js`, modo simulado) y PostgreSQL (`postgres.js`).
- [ ] Dos envíos con la misma clave producen un solo intento en el historial; dos claves distintas producen dos intentos.
- [ ] Tras un error `sin_conexion`, el botón permite reintentar y conserva el mensaje actual ("No pudimos confirmar la operación con el servidor…").
- [ ] Pruebas automáticas en `api/test/api.test.js`: clave repetida, clave distinta y aislamiento entre empresas.
- [ ] Evidencia para el semestral: captura del historial con un único intento tras un doble envío (pendiente de captura).

Notas: queda fuera de alcance comparar el contenido del archivo cuando la clave se repite; la clave identifica el envío, no el archivo. La columna `clave` y el `UNIQUE (serie_id, clave)` de `planilla_eventos` pertenecen a las revisiones del operador y no cubren la primera carga: la unicidad nueva debe vivir a nivel de empresa y resolverse antes de `crearSerie`. Las tablas `validaciones`, `envios` y `cargas` no las usa hoy `postgres.js`; si se reutilizan para esta clave hay que integrarlas primero, y si no, conviene eliminarlas en un cambio aparte. El portal envía la cabecera desde `web/src/api/client.js` y el modo simulado de `web/src/api/mock.js` mantiene el mismo comportamiento.

## HU-33 — Revisión de trabajadores por páginas (2 pts)

> Estado: implementada en el árbol de trabajo; falta compilar el portal y capturar la evidencia antes de marcar los criterios.

Como elaborador u operador, quiero navegar la lista de trabajadores por páginas, para revisar archivos de hasta 10 000 registros sin que el navegador se degrade.

Contexto: el producto admite 10 000 registros por archivo (`README.md`) y `web/src/pages/Resultado.jsx` pinta todas las filas del intento en una sola tabla.

Criterios de aceptación:

- [ ] La tabla de trabajadores se muestra en páginas de 50 filas, con "Anterior", "Siguiente" y "Página X de Y".
- [ ] Los filtros (todos, con observaciones, sin observaciones) y la búsqueda se aplican antes de paginar; al cambiar filtro o búsqueda se vuelve a la página 1.
- [ ] El pie conserva los totales del intento completo y añade el número de visibles.
- [ ] Expandir una fila y su desglose CSS funciona en cualquier página.
- [ ] Las descargas CSV (reporte de observaciones y liquidación) siguen usando el intento completo, no la página visible.
- [ ] El cambio de página se anuncia en una región `role="status"` del pie, sin mover el foco de la tabla.
- [ ] Evidencia para el semestral: navegador con el ejemplo de 200 empleados (`sipe_referencia_correcta.xlsx`) y con un archivo de 1 000 filas; captura de la página 2 con filtro activo (pendiente de captura).

Notas: sin cambios en `shared/planillas.js` ni en `reglas.js`. La paginación es del portal; la API sigue devolviendo el intento completo.

## HU-34 — Listas largas con carga progresiva (1 pt)

> Estado: implementada en el árbol de trabajo; falta compilar el portal y capturar la evidencia antes de marcar los criterios.

Como usuario del portal, quiero que Historial y Bandeja muestren las listas por bloques, para encontrar una planilla sin recorrer decenas de filas.

Criterios de aceptación:

- [ ] Historial y Bandeja muestran 20 filas y un botón "Ver más" que añade otras 20.
- [ ] Los filtros, los contadores por estado y el estado vacío actuales no cambian.
- [ ] El contador indica "mostrando X de Y" cuando la lista está truncada.
- [ ] Al cambiar cualquier filtro o al pulsar "Actualizar", la lista vuelve a 20 filas.
- [ ] Evidencia para el semestral: navegador en modo simulado; captura con "Ver más" tras aplicar un filtro (pendiente de captura).

Notas: archivos `web/src/pages/Historial.jsx` y `web/src/pages/Bandeja.jsx`; sin cambios de API.

## HU-35 — Referencia reutilizable al corregir (1 pt)

> Estado: implementada en el árbol de trabajo; falta compilar el portal y capturar la evidencia antes de marcar los criterios.

Como elaborador, quiero que la referencia de contraste se conserve al corregir un intento, para no volver a adjuntarla en cada corrección de la misma sesión.

Contexto: hoy `web/src/pages/Cargar.jsx` pide adjuntarla de nuevo y lo advierte con el texto "Adjunta nuevamente la referencia para este intento. No se reutiliza automáticamente la del anterior."

Criterios de aceptación:

- [ ] Al entrar a "corregir" desde un intento que se contrastó con referencia, el chip muestra el nombre y el tamaño de esa misma referencia.
- [ ] El usuario puede quitarla; si la quita, el nuevo intento se valida sin contraste.
- [ ] Si no la quita, el nuevo intento se contrasta contra ella sin volver a seleccionar archivo.
- [ ] El texto que pide adjuntarla de nuevo desaparece.
- [ ] La referencia se guarda en el contexto de sesión (`web/src/state/Sesion.jsx`) indexada por el `serieId` que devuelve la primera validación exitosa, y se recupera al abrir `Cargar?serie=…`; así sobrevive a `Cargar → Resultado → Resumen → Cargar`.
- [ ] No se persiste en `localStorage` ni `sessionStorage`: un `File` no es serializable y la referencia se pierde al recargar la página, como declara el criterio siguiente.
- [ ] Limitación documentada en la interfaz y en este backlog: la referencia vive en la sesión del navegador; al recargar la página se pide de nuevo. No se guarda en el servidor.
- [ ] Evidencia para el semestral: navegador con carga contrastada, corrección y verificación del contraste sin volver a adjuntar; captura de ambos pasos (pendiente de captura).

Notas: sin cambios de API ni de base de datos; persistir la referencia en el servidor queda fuera de alcance. El modo simulado de `web/src/api/mock.js` replica el mismo comportamiento y el despliegue no cambia.

## HU-36 — Descarga del archivo depurado para SIPE (3 pts)

> Estado: implementada en el árbol de trabajo con 6 pruebas nuevas; falta capturar la evidencia y marcar los criterios.

Como elaborador, quiero descargar las filas sin observaciones con las columnas de la SIPE, para subir la planilla corregida al sistema oficial sin volver a armarla a mano.

Contexto: `Resultado` ya descarga el reporte de observaciones y la liquidación, pero la planilla limpia debe reconstruirse. `shared/planillas.js` ya define `COLUMNAS_SIPE` y `NOMBRES_SIPE` con las 5 columnas de identificación y los 20 rubros.

Criterios de aceptación:

- [ ] El resumen del intento muestra el botón "Archivo para SIPE (CSV)" cuando hay registros sin observaciones.
- [ ] El CSV lleva el encabezado del formato y una fila por trabajador válido, en el orden de `COLUMNAS_SIPE` (25 columnas).
- [ ] Los registros con observaciones no se incluyen: el archivo solo lleva filas limpias.
- [ ] Los valores se escapan y neutralizan fórmulas con `escaparCsv`; el archivo lleva BOM para abrir con tildes en Excel.
- [ ] El nombre incluye período e intento: `planilla_depurada_sipe_<periodo>_intento_<n>.csv`.
- [ ] Los campos ausentes salen vacíos, no como `undefined`.
- [ ] Pruebas en `web/src/exportar.test.js` (6): orden de las 25 columnas, encabezado y escape, filtro de válidos, rubros ausentes vacíos, nombre del archivo y nombres del encabezado.
- [ ] Evidencia para el semestral: navegador en modo simulado con los 200 trabajadores del ejemplo SIPE; descarga con 25 columnas y 200 filas (captura pendiente).

Notas: archivo `web/src/exportar.js`; reutiliza `COLUMNAS_SIPE` y `NOMBRES_SIPE` sin tocar `reglas.js` ni la API. La descarga usa el intento completo, no la página visible.

## HU-37 — Huella SHA-256 en el comprobante (3 pts)

> Estado: implementada en el árbol de trabajo con 4 pruebas nuevas; falta capturar la evidencia y marcar los criterios.

Como usuario del portal, quiero que el comprobante muestre la huella SHA-256 del intento validado, para demostrar que los datos impresos no cambiaron después de la validación.

Contexto: el comprobante imprimible resume liquidación y contraste, pero nada permite comparar dos copias del mismo intento.

Criterios de aceptación:

- [ ] La pantalla de resumen muestra la huella SHA-256 del intento seleccionado.
- [ ] El comprobante impreso repite exactamente la misma huella.
- [ ] La huella se calcula sobre datos canónicos (empresa, período, tipo, archivo y las 25 columnas de cada fila); el orden de las claves de rubros no altera el resultado.
- [ ] Cambiar un rubro o el período cambia la huella.
- [ ] Se usa `crypto.subtle` del navegador, sin dependencias nuevas ni envío de datos al servidor.
- [ ] Si el intento no trae datos, el comprobante imprime "No disponible" en lugar de una huella vacía.
- [ ] Pruebas en `shared/huella.test.js` (4): vectores conocidos de SHA-256 ("abc" y ""), 64 hex estables, cambio ante rubro o período y orden de claves indiferente.
- [ ] Evidencia para el semestral: navegador en modo simulado; la misma huella en pantalla y en el comprobante (captura pendiente).

Notas: `shared/huella.js` y `web/src/pages/Resumen.jsx`; sin endpoints nuevos ni cambios en la base de datos.

## HU-38 — Comprobación con la planilla del período anterior (3 pts)

> Estado: implementada en el árbol de trabajo con 4 pruebas de `shared` y 1 de API; recorrido en el navegador contra la API local. Falta capturar la evidencia y marcar los criterios.

Como elaborador, quiero comprobar la planilla actual contra la última planilla cargada del período anterior de la misma empresa y tipo, para detectar altas, bajas y cambios de rubros antes de presentarla.

Contexto: la serie conserva intentos del mismo período, y el contraste compara con una nómina de referencia del mismo período. Nada relaciona una planilla mensual con la del mes anterior, que es donde suelen aparecer trabajadores que entran o salen y sueldos que cambian.

Criterios de aceptación:

- [ ] El detalle del último intento muestra la sección "Comprobación con el período anterior" con cambios, altas y bajas.
- [ ] La referencia es la última planilla cargada del período inmediatamente anterior de la misma empresa y tipo; no se cruzan empresas ni tipos.
- [ ] Los trabajadores se emparejan por tipo y número de documento y se comparan las 25 columnas SIPE, días laborados y código de ocupación sin modificar `reglas.js` ni `planillas.js`.
- [ ] Si no hay período anterior, la respuesta devuelve `disponible: false` con un motivo y la interfaz lo explica; no declara coincidencias.
- [ ] Si los intentos no conservan el detalle de trabajadores, la comparación queda como no comparable y lista los conflictos.
- [ ] La sección permite buscar por nombre o documento y declara qué se comprobó y qué queda sin verificar.
- [ ] Pruebas en `shared/periodo-anterior.test.js` (4): elección del período anterior, altas/bajas/cambios, ausencia de período anterior y conflicto sin detalle; `api.test.js` (1): recorrido de octubre a noviembre y aislamiento entre empresas.
- [ ] Evidencia para el semestral: navegador contra la API local; octubre y noviembre con 1 cambio de sueldo, 1 alta y 1 baja (captura pendiente).

Notas: `shared/periodo-anterior.js`; `GET /planillas/{id}/periodo-anterior` en `api/src/app.js` con `obtenerSerieAnterior` en `memoria.js` y `postgres.js`; espejo en `web/src/api/mock.js` y sección en `Resultado.jsx`. La comprobación usa lo cargado en el portal, no la nómina oficial.

## HU-39 — Bitácora de auditoría de solo lectura (3 pts)

> Estado: implementada y verificada el 3 dic 2026 con `api/test/bitacora-usuarios.test.js`, PostgreSQL 16 y recorrido en el navegador.

Como operador, quiero consultar una bitácora de quién hizo qué y cuándo en mi empresa, para auditar las planillas sin poder alterar el registro. Sigue el modelo de la bitácora (HU-21) del proyecto de Registro de Naves.

Criterios de aceptación:

- [x] Se registran inicio de sesión, inicio fallido, cuenta bloqueada, intento con cuenta bloqueada, carga, envío al operador, autorización, devolución con motivo y descarga del archivo original.
- [x] `GET /bitacora` responde solo al Operador (403 al Elaborador) y solo con su empresa; filtra por planilla y por acción, del más reciente al más antiguo.
- [x] No hay rutas para editar ni borrar (404) y en PostgreSQL un trigger rechaza UPDATE, DELETE y TRUNCATE.
- [x] Los reintentos con la misma clave de idempotencia no duplican filas.
- [x] Pantalla «Bitácora» en el menú del Operador y enlace «Ver bitácora» en cada planilla; espejo en `mock.js`.

## HU-40 — Usuarios en base de datos con BCrypt y bloqueo (3 pts)

> Estado: implementada y verificada el 3 dic 2026 con las mismas pruebas.

Como responsable de seguridad, quiero que las cuentas vivan en la base de datos con contraseña cifrada y bloqueo por intentos, para no tener credenciales escritas en el código. Sigue el modelo de usuarios del proyecto de Registro de Naves.

Criterios de aceptación:

- [x] Tabla `usuarios` con `clave_hash` BCrypt (costo 10); las cuentas iniciales se crean al arrancar si no existen.
- [x] Tres contraseñas incorrectas seguidas bloquean la cuenta 15 minutos (423 `cuenta_bloqueada`); un ingreso correcto reinicia el contador.
- [x] El usuario inexistente responde 401 con el mismo tiempo de respuesta (hash de relleno) y no se anota.
- [x] `npm run usuarios -- listar | crear | desbloquear` administra las cuentas en PostgreSQL y deja constancia en la bitácora.
- [x] Fallos simultáneos se cuentan todos (un solo UPDATE en PostgreSQL).

## Cómo responde a la pregunta de la portada

| Eje | Lo que ya existe | Lo que suma el Sprint 10 |
|---|---|---|
| Calidad | Reporte por fila y campo, contrato verificado, 12 defectos documentados y 10 cerrados | Reintentos sin duplicados (cierra DEF-S7-01), huella SHA-256 que firma el intento validado y bitácora de auditoría inalterable |
| Experiencia | Filtros, búsqueda, exportaciones CSV y comprobante imprimible | Paginación de trabajadores, listas progresivas, referencia reutilizable, entrega depurada compatible con la SIPE y comprobación con el período anterior |
| Escala | Límite de 10 000 registros por archivo | La interfaz deja de penalizar los archivos grandes y la salida vuelve al sistema oficial sin retipeo |

## Facturación del Sprint 10

HU-32 (2) + HU-33 (2) + HU-34 (1) + HU-35 (1) + HU-36 (3) + HU-37 (3) + HU-38 (3) + HU-39 (3) + HU-40 (3) = **21 puntos**.

Con la fórmula vigente (planilla B/.1.476,00 + infraestructura B/.900,00 + 21 puntos × B/.15,00 + 10 % de contingencia + 30 % de ganancia) el valor es **B/.3.848,13** (antes de HU-39 y HU-40 era B/.3.719,43). Cada punto mueve B/.21,45.

Las candidatas restantes de la lista del Sprint 9 (tablero de errores evitados, alertas de vencimiento y centro de ayuda) no entran en este sprint; quedan como backlog posterior. La descarga depurada, la huella SHA-256 y la comprobación con el período anterior pasaron de candidatas a HU-36, HU-37 y HU-38.

## Cierre de cuentas

1. La base queda en 79 puntos (16 del Sprint 0, 31 del Sprint 1, 16 del Sprint 2 y 16 del Sprint 3); los 3 puntos de HU-15 se cuentan en el Sprint 3, igual que en `docs/trazabilidad.md`.
2. El Review Final presenta los sprints como S1 a S10 sin cambiar los identificadores de las HU; las facturas se citan con su número emitido.
3. Con el Sprint 10 en 21 puntos, el proyecto cierra en 122 ejecutados + 21 = **143 puntos planificados** (79 + 21 + 14 + 8 + 21).

## Hecho cuando

Historia implementada, con pruebas donde aplique, documentación actualizada, fila de `docs/trazabilidad.md` al día y evidencia capturada para el Review Final.