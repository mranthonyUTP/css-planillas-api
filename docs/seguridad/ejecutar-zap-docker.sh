#!/usr/bin/env bash
# Escaneo ZAP autenticado usando Docker (no requiere instalar ZAP).
# Uso: bash docs/seguridad/ejecutar-zap-docker.sh
# Requisitos: Docker Desktop en marcha y API en marcha con RATE_LIMIT_MAX=0.
set -euo pipefail

RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
cd "$RAIZ"

API_URL=${API_URL:-http://localhost:3000}
RUC=${RUC:-155123456-2-2020}
USUARIO=${USUARIO:-ana.contabilidad}
CLAVE=${DEMO_PASSWORD:-demo1234}

docker info > /dev/null 2>&1 || {
  echo "ERROR: Docker no está en marcha. Abre Docker Desktop y vuelve a intentarlo."
  exit 1
}

echo "[1/5] Verificando la API en $API_URL ..."
curl -fsS "$API_URL/salud" > /dev/null || {
  echo "ERROR: la API no responde en $API_URL. Inicia la API antes del escaneo."
  exit 1
}

echo "[2/5] Obteniendo un token de la empresa de prueba ..."
TOKEN=$(curl -fsS -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"ruc\":\"$RUC\",\"usuario\":\"$USUARIO\",\"clave\":\"$CLAVE\"}" \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
[ -n "$TOKEN" ] || {
  echo "ERROR: no se pudo iniciar sesión con $USUARIO / $RUC."
  exit 1
}

echo "[3/5] Comprobando que el rate limit no intervenga en el escaneo ..."
LIMITE=$(curl -sS -D - -o /dev/null -H "Authorization: Bearer $TOKEN" "$API_URL/cargas" \
  | tr -d '\r' | awk -F': ' 'tolower($1)=="x-ratelimit-limit"{print $2}' | head -1)
if [ -n "$LIMITE" ] && [ "$LIMITE" != "0" ]; then
  echo "ERROR: el rate limit está activo (X-RateLimit-Limit: $LIMITE)."
  echo "Reinicia la API con RATE_LIMIT_MAX=0 y vuelve a ejecutar."
  exit 1
fi

mkdir -p docs/evidencias/zap
LOG=docs/evidencias/zap/ejecucion-bloque4-docker.log
HOST_DIR=$(cygpath -w "$RAIZ" 2>/dev/null | sed 's|\\|/|g' || echo "$RAIZ")

echo "[4/5] Ejecutando ZAP en Docker sobre host.docker.internal:3000 ..."
export MSYS_NO_PATHCONV=1
docker run --rm -t \
  -v "$HOST_DIR:/zap/wrk:rw" \
  --add-host=host.docker.internal:host-gateway \
  ghcr.io/zaproxy/zaproxy:stable \
  zap.sh -cmd -autorun /zap/wrk/docs/seguridad/zap/plan-docker.yaml \
  -config "replacer.full_list(0).description=auth" \
  -config "replacer.full_list(0).enabled=true" \
  -config "replacer.full_list(0).matchtype=REQ_HEADER" \
  -config "replacer.full_list(0).matchstr=Authorization" \
  -config "replacer.full_list(0).regex=false" \
  -config "replacer.full_list(0).replacement=Bearer $TOKEN" 2>&1 | tee "$LOG"

echo "[5/5] Listo."
echo "  Informe HTML: docs/evidencias/zap/bloque4-informe.html"
echo "  Informe JSON: docs/evidencias/zap/bloque4-informe.json"
echo "  Consola:      $LOG"