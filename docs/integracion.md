# Integración con la API de planillas

Contrato legible por máquina: [`api/openapi.yaml`](../api/openapi.yaml) (OpenAPI 3.1).
El portal no presenta planillas ante la CSS: pre-valida el archivo antes de que el
responsable lo suba a SIPE o *Mi Caja Digital*. Esta API es la vía para integrar esa
pre-validación en un sistema de nómina propio.

## 1. Autenticación

`POST /auth/login` con `{ "ruc", "usuario", "clave" }` devuelve un JWT de corta duración.
Envíalo como `Authorization: Bearer <token>` en el resto de las operaciones.

- Las cuentas locales de demostración se deshabilitan con `AUTH_MODE=oidc`
  (producción), donde la API valida los tokens del proveedor OIDC por JWKS.
- `ELABORADOR` carga y corrige planillas; `OPERADOR` autoriza o devuelve la revisión.
- El token solo permite ver el RUC asignado. Un identificador ajeno responde `404`.

## 2. Carga y pre-validación

`POST /planillas/validar` es `multipart/form-data`:

| Campo | Obligatorio | Contenido |
| --- | --- | --- |
| `archivo` | sí | `.csv` o `.xlsx`, hasta 5 MB (`MAX_FILE_MB`) |
| `periodo` | sí | `AAAA-MM` |
| `tipo` | sí | `Regular`, `Complementaria` o `Corrección` |
| `serieId` | no | UUID de la serie cuando se corrige un intento anterior |
| `referencia` | no | Nómina del mismo período para el contraste por identidad |

Formatos aceptados: demo de 5 columnas y SIPE de 25 columnas. Límites técnicos:
10 000 registros por archivo y dos archivos por solicitud. La respuesta es el intento
con `valida`, `formato`, `filas`, `totalSalarios`, `trabajadores`, `errores` y `contraste`.
Las diferencias de contraste se informan como `para_revisar`: no bloquean la validación.
La cabecera opcional `Idempotency-Key` identifica el envío por empresa: un reintento con la
misma clave devuelve el intento ya guardado sin volver a procesar el archivo.

## 3. Revisión interna

1. `POST /planillas/{id}/enviar-operador` con `{ "intentoId" }` envía un intento sin
   errores de formato a revisión.
2. `POST /planillas/{id}/decision-operador` con `{ "intentoId", "decision" }` decide
   `autorizar` o `devolver`; al devolver, `motivo` es obligatorio.
3. `GET /planillas/{id}` devuelve la serie con sus intentos y `revisionesInternas`,
   la bitácora cronológica de envíos y decisiones.

Ambas escrituras exigen la cabecera `Idempotency-Key` (8–128 caracteres
`A-Z a-z 0-9 _ -`). Reutilizar la clave con otro contenido responde `409`: el
reintento seguro consiste en repetir la misma solicitud con la misma clave.

## 4. Límite de solicitudes y errores

El límite es de 60 solicitudes por minuto por RUC (o IP si no hay token). La respuesta
incluye `X-RateLimit-Limit` y `X-RateLimit-Remaining`; al excederse, `429` con
`Retry-After` en segundos.

Los errores usan JSON `{ "mensaje": string, "codigo": string }`:

| Estado | Uso |
| --- | --- |
| `400` | Cuerpo, archivo, período, tipo, UUID o clave inválidos |
| `401` | Token ausente o inválido |
| `403` | Perfil sin permiso para la operación |
| `404` | Recurso fuera del RUC autenticado o ruta inexistente |
| `409` | Estado, versión o clave de idempotencia incompatible |
| `413` | Archivo sobre el límite de tamaño |
| `429` | Límite de solicitudes excedido |

## 5. Cliente de ejemplo

`api/scripts/cliente-integracion.js` inicia sesión, carga un archivo y resume el
resultado (código de salida `0` si es válido, `1` si tiene observaciones o falla).

```bash
cd api
API_URL=http://localhost:3000 \
RUC=155123456-2-2020 USUARIO=ana.contabilidad CLAVE=demo1234 \
ARCHIVO=../web/public/ejemplos/planilla_correcta.csv PERIODO=2026-11 \
node scripts/cliente-integracion.js
```

`REFERENCIA=./nomina.csv` añade el contraste. En producción sustituye las credenciales
de demostración por las del proveedor OIDC.

La prueba `api/test/contrato.test.js` se ejecuta con `npm test` en cada push: compara
el contrato con las rutas realmente montadas por Express y verifica que cada operación
documentada responda un estado y formato declarados. Un cambio de ruta sin actualizar
el contrato deja la CI en rojo.
