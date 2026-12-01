# Procedimiento de escaneo ZAP (HU-15)

Escaneo pasivo y activo con OWASP ZAP sobre la API, autenticado con una empresa de
prueba. Se ejecutó el 25 de noviembre de 2026 con ZAP 2.17.0 y Java 17 contra el
entorno local (`docker compose up`), porque el staging de Render no está desplegado
(`https://css-planillas-api.onrender.com` responde 404).

## Requisitos

- Java 17 o superior.
- ZAP 2.17.0 Crossplatform (descarga desde `github.com/zaproxy/zaproxy/releases`).
- API en marcha en `http://localhost:3000` con usuarios de demostración.

## Pasos

1. Obtener un token de la empresa de prueba:

   ```bash
   TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
     -H "Content-Type: application/json" \
     -d '{"ruc":"155123456-2-2020","usuario":"ana.contabilidad","clave":"demo1234"}' \
     | sed -E 's/.*"token":"([^"]+)".*/\1/')
   ```

2. Guardar el plan de automatización (`plan.yaml`). El contrato OpenAPI es la
   semilla: agrega las 11 rutas documentadas, sin depender del rastreo del sitio.

   ```yaml
   env:
     contexts:
       - name: api-local
         urls: [http://localhost:3000]
         includePaths: [http://localhost:3000.*]
     parameters:
       failOnError: false
       progressToStdout: true
   jobs:
     - type: passiveScan-config
       parameters: { maxAlertsPerRule: 20, scanOnlyInScope: true }
     - type: openapi
       parameters:
         apiFile: api/openapi.yaml
         targetUrl: http://localhost:3000
         context: api-local
     - type: passiveScan-wait
       parameters: { maxDuration: 5 }
     - type: activeScan
       parameters: { context: api-local, maxRuleDurationInMins: 1, maxScanDurationInMins: 10, threadPerHost: 5 }
     - type: report
       parameters: { template: traditional-json, reportDir: docs/evidencias/zap, reportFile: informe-zap }
     - type: report
       parameters: { template: traditional-html, reportDir: docs/evidencias/zap, reportFile: informe-zap }
   ```

3. Ejecutar ZAP sin interfaz, con el token en la cabecera `Authorization`:

   ```bash
   bash zap.sh -cmd -dir /tmp/zap-sesion -autorun plan.yaml \
     -config "replacer.full_list(0).description=auth" \
     -config "replacer.full_list(0).enabled=true" \
     -config "replacer.full_list(0).matchtype=REQ_HEADER" \
     -config "replacer.full_list(0).matchstr=Authorization" \
     -config "replacer.full_list(0).regex=false" \
     -config "replacer.full_list(0).replacement=Bearer $TOKEN"
   ```

4. Revisar `docs/evidencias/zap/`: `informe-zap.html`, `informe-zap.json` y la
   salida de la ejecución en `ejecucion.log`.

## Resultado del 25 de noviembre de 2026

- 11 rutas importadas del contrato; respuestas 2xx en las rutas autenticadas.
- 0 alertas pasivas y 0 alertas activas. La API responde con las cabeceras de
  Helmet (CSP, `X-Content-Type-Options`, HSTS, `X-Frame-Options`), no refleja
  entradas y valida el cuerpo antes de usarlo.
- Limitaciones: no hay navegador para las reglas de DOM XSS (`DomXssScanRule`
  se omitió) y el escaneo no cubre el portal estático ni servicios externos.
- Cuando el staging esté desplegado, se repite con `targetUrl` y el token de la
  empresa de staging; el plan es el mismo.

## Hallazgos Alto o Medio

Ninguno. Si aparecen en una ejecución futura, cada uno se corrige o se acepta con
justificación escrita en este documento antes del cierre del sprint. Las reglas
desactivadas del escáner (`DomXssScanRule`, Log4Shell sin OAST) quedan anotadas
como límite del procedimiento, no como ausencia de riesgo.


### Corrida del 1 de diciembre de 2026 (código final del Sprint 10, commit f8473cd)

ZAP 2.17.1, escaneo activo autenticado con openapi.yaml: 3.133 peticiones.
Resultado: 0 alertas altas, 1 media, 0 bajas.
Informe: docs/evidencias/zap/sprint10-zap-informe.html

- Format String Error (30002), 3 instancias en POST /planillas/validar
  (multipart: archivo, referencia, periodo, tipo, serieId): ZAP lo infiere porque
  se cerró la conexión, sin evidencia en la respuesta. Al repetir las mismas cargas
  con curl en cada campo, la API respondió 400 (periodo, tipo, serieId) o 200
  (referencia, nombre del archivo) y siguió en línea. Node no interpreta cadenas de
  formato. Se clasifica como falso positivo.
- HTTP Only Site ya no aparece en esta corrida.