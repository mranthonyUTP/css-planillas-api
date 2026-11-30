# Evidencias del Review Final (Sprints 9 y 10)

Material reunido para el Review Final del Sprint 10. Todo se generó contra el entorno local
(`docker compose up` → API en `http://localhost:3000`; `npm run dev` → portal en
`http://localhost:5173`), con la empresa de demostración `155123456-2-2020`.

## `portal/` — capturas del portal

| Archivo | Qué muestra | Historia |
|---|---|---|
| `01-ingreso.png` | Pantalla de ingreso con RUC, usuario y clave. | Base |
| `02-cargar-guia-columnas.png` | Panel «Antes de cargar» abierto con las 25 columnas, formato y ejemplo. | HU-30 |
| `03-prechequeo-valido.png` | Pre-chequeo de un SIPE de 25 columnas: 200 filas, 27.4 KB, encabezado completo. | HU-31 |
| `04-prechequeo-incompleto.png` | Pre-chequeo de un CSV de 3 columnas con las dos columnas faltantes listadas. | HU-31 |
| `05-historial.png` | Historial con acciones por fila (Ver planilla / Ver intentos). | Sprint 7 |
| `06-intentos-en-fila.png` | Intentos abiertos dentro de la fila, sin franja aparte. | DEF-S9-02 |
| `07-revision.png` | Revisión de una planilla: 200 trabajadores, sueldos y cuotas CSS estimadas. | HU-23 |

## `cliente-ejemplo/` — cliente de integración (HU-29)

- `ejecucion-exitosa.txt`: login, carga de `planilla_correcta.csv` y resumen, salida 0.
- `ejecucion-con-errores.txt`: carga de `planilla_con_errores.csv`, cinco errores por fila y campo, salida 1.

Se ejecutó con la imagen de la API y la red de `docker compose`; no se guardan
tokens ni credenciales en los archivos.

## `zap/` — escaneo de seguridad (HU-15)

Ejecutado el 25 de noviembre de 2026 con ZAP 2.17.0 contra la API local
(`http://localhost:3000`), autenticado con la empresa de demostración. El contrato
OpenAPI alimentó las 11 rutas y se corrieron el escaneo pasivo y el activo.

- `informe-zap.html` y `informe-zap.json`: informes de ZAP, sin alertas.
- `ejecucion.log`: salida completa de la ejecución (versión, objetivo, trabajos y tiempos).

El procedimiento repetible está en `docs/procedimiento-zap.md`. El staging de Render
no está desplegado; cuando lo esté, se repite el mismo plan contra esa URL.
