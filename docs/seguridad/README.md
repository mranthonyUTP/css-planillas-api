# Bloque 4 — pruebas de seguridad con Katalon y OWASP ZAP

Kit gratuito y repetible para el cierre del Sprint 8 (HU-13 y HU-15). Incluye un
proyecto Katalon listo para abrir, 10 casos automatizados y dos formas de ejecutar
ZAP sin pagar licencias.

## Qué hay aquí

```
docs/seguridad/
├── README.md                          esta guía
├── ejecutar-zap.sh                    escaneo con ZAP instalado
├── ejecutar-zap-docker.sh             escaneo con Docker (sin instalar ZAP)
├── katalon/CSS_Planillas_Seguridad/   proyecto Katalon (tipo Web Service)
│   ├── Test Cases/Bloque4/            10 casos de prueba
│   ├── Scripts/Bloque4/               script Groovy de cada caso
│   ├── Keywords/seguridad/            cliente HTTP reutilizable
│   └── Test Suites/                   TS_Bloque4_Seguridad y TS_Bloque4_RateLimit
└── zap/
    ├── plan-autenticado.yaml          plan de automatización (localhost)
    └── plan-docker.yaml               plan de automatización (contenedor)
```

Los informes se guardan en `docs/evidencias/zap/`. Las capturas de Katalon van en
`docs/evidencias/seguridad/` (créala si no existe).

## Requisitos (todos gratuitos)

- Node.js 20 o superior (ya lo tienes).
- Katalon Studio edición gratuita (registro gratuito en katalon.com).
- OWASP ZAP 2.17 o superior, o Docker Desktop si prefieres no instalarlo.
- La API en marcha. Las pruebas usan el almacenamiento en memoria por defecto; si
  no defines `DATABASE_URL`, no necesitas PostgreSQL.

## Parte 1 — Katalon Studio

### 1.1 Abrir el proyecto

1. Abre Katalon Studio y elige **File > Open Project**.
2. Selecciona la carpeta `docs/seguridad/katalon/CSS_Planillas_Seguridad`.
3. Si Katalon pide compilar el proyecto, acepta (**Build Project**).

Si tu versión no abre la carpeta, abre un proyecto nuevo y copia las carpetas:

1. **File > New Project** → tipo **Web Service/API** → nombre `CSS_Planillas_Seguridad`.
2. Copia dentro del proyecto nuevo las carpetas `Test Cases`, `Scripts`, `Keywords`
   y `Data Files` de este kit.
3. **Project > Build Project** y refresca con **F5**.

### 1.2 Levantar la API para la suite funcional

La suite principal hace unas 25 peticiones. Si el límite de tasa está en 5, la
mayoría recibirá 429; por eso se usa un límite alto en esta corrida:

```bash
# Git Bash
cd api
RATE_LIMIT_MAX=500 npm start
```

```powershell
# PowerShell
cd api
$env:RATE_LIMIT_MAX="500"; npm start
```

```bat
:: CMD
cd api
set RATE_LIMIT_MAX=500
npm start
```

### 1.3 Ejecutar `TS_Bloque4_Seguridad`

En Katalon abre `Test Suites/TS_Bloque4_Seguridad` y pulsa **Run** (botón verde).
Tarda menos de un minuto. Resultado esperado: **9/9 casos aprobados**.

| Caso | Verifica | Resultado esperado |
|---|---|---|
| TC01_LoginEmpresaA | Login de la Empresa A | 200, token, rol ELABORADOR, RUC A |
| TC02_LoginCredencialesInvalidas | Contraseña incorrecta | 401 `no_autorizado`, sin token |
| TC03_LoginEmpresaCruzada | Cuenta A pidiendo RUC B | 403 `empresa_no_asignada` |
| TC04_TokenAusenteOManipulado | Sin token y token alterado | 401 en ambos casos |
| TC05_AislamientoEntreEmpresas | B lee y modifica una serie de A | 404; la bandeja de B no la contiene |
| TC06_RolInsuficiente | OPERADOR intenta cargar | 403 `sin_permiso` |
| TC07_CargaSinArchivo | Carga sin archivo | 400 `solicitud_invalida` |
| TC08_CabecerasSeguridad | Helmet | CSP, HSTS, nosniff, X-Frame-Options |
| TC09_CORSRestringido | Origen desconocido | Sin `Access-Control-Allow-Origin` |

TC05 crea una planilla de la Empresa A si no existe, usando el CSV incluido en
`Data Files/planilla_correcta.csv`. No necesitas preparar datos a mano.

### 1.4 Ejecutar `TS_Bloque4_RateLimit` (HU-13)

Detén la API, vuelve a levantarla con el límite en 5 y **sin reiniciar nada más**:

```bash
# Git Bash
cd api
RATE_LIMIT_MAX=5 npm start
```

En Katalon abre `Test Suites/TS_Bloque4_RateLimit` y pulsa **Run**.
Resultado esperado: **1/1 aprobado**, con este detalle en el Log Viewer:

```
Petición 1: HTTP 200 | X-RateLimit-Remaining=4
Petición 2: HTTP 200 | X-RateLimit-Remaining=3
Petición 3: HTTP 200 | X-RateLimit-Remaining=2
Petición 4: HTTP 200 | X-RateLimit-Remaining=1
Petición 5: HTTP 200 | X-RateLimit-Remaining=0
Petición 6: HTTP 429 | Retry-After=59
Petición 7: HTTP 429 | Retry-After=59
Petición 8: HTTP 429 | Retry-After=59
```

Si el caso falla diciendo que el límite actual no es 5, reinicia la API con
`RATE_LIMIT_MAX=5` y repite. El contador se reinicia cada 60 segundos.

### 1.5 Capturas para la entrega

Toma captura de la pestaña **Results** de cada suite y del **Log Viewer** de
TC10. Guárdalas como:

- `docs/evidencias/seguridad/katalon-ts-bloque4.png`
- `docs/evidencias/seguridad/katalon-rate-limit.png`

### 1.6 Variables opcionales

El kit funciona sin configuración. Si tu API no está en `http://localhost:3000`
o cambiaste la contraseña de demostración, define estas variables de entorno antes
de abrir Katalon:

| Variable | Valor por defecto | Para qué |
|---|---|---|
| `API_URL` | `http://localhost:3000` | URL base de la API |
| `DEMO_PASSWORD` | `demo1234` | Clave de las cuentas demo |
| `PLANILLA_CSV` | `Data Files/planilla_correcta.csv` | Archivo para crear la serie de TC05 |

## Parte 2 — OWASP ZAP (HU-15)

El plan importa las **11 rutas** de `api/openapi.yaml` y ejecuta el escaneo pasivo y
el activo con todas las reglas sobre cada ruta y método. Eso son cientos de
comprobaciones por corrida.

Antes de escanear, levanta la API **con el rate limit desactivado**; si no, ZAP
recibirá 429 y el informe queda inservible:

```bash
cd api
RATE_LIMIT_MAX=0 npm start
```

### Opción A — ZAP instalado (recomendada si ya lo tienes)

Instala OWASP ZAP desde `https://www.zaproxy.org/download/` y ejecuta:

```bash
bash docs/seguridad/ejecutar-zap.sh
```

El script inicia sesión, comprueba que el rate limit esté desactivado, lanza ZAP
con el token en la cabecera `Authorization`, y deja los informes en
`docs/evidencias/zap/` (`bloque4-informe.html` y `bloque4-informe.json`).

Si ZAP está en una ruta distinta, indícala:

```bash
ZAP_HOME="/c/Program Files/ZAP/2.17.0" bash docs/seguridad/ejecutar-zap.sh
```

### Opción B — Docker (sin instalar ZAP)

Con Docker Desktop en marcha:

```bash
bash docs/seguridad/ejecutar-zap-docker.sh
```

La primera vez descarga la imagen oficial de ZAP. Los informes quedan en el mismo
`docs/evidencias/zap/`.

### Opción C — ZAP con interfaz gráfica

1. Obtén un token:

   ```bash
   curl -s -X POST http://localhost:3000/auth/login \
     -H "Content-Type: application/json" \
     -d '{"ruc":"155123456-2-2020","usuario":"ana.contabilidad","clave":"demo1234"}'
   ```

2. En ZAP: **Import > Import an OpenAPI definition from local file** y elige
   `api/openapi.yaml` con base URL `http://localhost:3000`.
3. En **Options > Replacer**, agrega una regla de tipo *Request Header*:
   coincidencia `Authorization`, reemplazo `Bearer <token>`, y actívala.
4. Selecciona el sitio importado y ejecuta **Attack > Active Scan**.
5. **Report > Generate Report**, formato HTML, y guarda como
   `docs/evidencias/zap/bloque4-informe.html` (junto al `.json` de la misma corrida).

### Lectura del informe

- `0` alertas High/Medium: se documenta el resultado y las limitaciones del
  escaneo (por ejemplo, reglas de DOM XSS sin navegador).
- Cualquier alerta High/Medium: se corrige o se acepta por escrito en
  `docs/procedimiento-zap.md` antes del cierre, indicando el riesgo residual.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `CustomKeywords ... not found` | Ejecuta **Project > Build Project** y revisa que exista `Keywords/seguridad/ApiCliente.groovy`. |
| TC10 falla con límite 500 | La API no se reinició con `RATE_LIMIT_MAX=5`; deténla y vuelve a levantarla. |
| La suite de seguridad recibe 429 | El límite quedó en 5; usa `RATE_LIMIT_MAX=500` para esa corrida. |
| ZAP aborta con “rate limit activo” | La API está con un límite distinto de 0; reiníciala con `RATE_LIMIT_MAX=0`. |
| No abre el proyecto Katalon | Crea un proyecto Web Service vacío y copia las cuatro carpetas indicadas en 1.1. |
| `La API no responde` | Verifica `http://localhost:3000/salud` y define `API_URL` si cambiaste el puerto. |

## Criterio de cierre

- Katalon: 10/10 casos aprobados (9 de seguridad + 1 de rate limiting).
- ZAP: informe HTML generado, con revisión de alertas y limitaciones anotadas.
- Evidencias guardadas en `docs/evidencias/` sin sobrescribir las anteriores.

Las credenciales de este kit son las cuentas de demostración del repositorio. No
se guardan tokens en archivos del proyecto.