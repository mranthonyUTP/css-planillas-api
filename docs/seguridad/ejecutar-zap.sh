#!/usr/bin/env bash
# Escaneo ZAP autenticado contra la API local (opción sin Docker).
# Uso: bash docs/seguridad/ejecutar-zap.sh
# Requisitos: API en marcha con RATE_LIMIT_MAX=0 y OWASP ZAP instalado.
set -euo pipefail

RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
cd "$RAIZ"

API_URL=${API_URL:-http://localhost:3000}
RUC=${RUC:-155123456-2-2020}
USUARIO=${USUARIO:-ana.contabilidad}
CLAVE=${DEMO_PASSWORD:-demo1234}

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
  echo "Reinicia la API con RATE_LIMIT_MAX=0 para que el escaneo activo no reciba 429."
  exit 1
fi

PLAN="docs/seguridad/zap/plan-autenticado.yaml"
if [ "$API_URL" != "http://localhost:3000" ]; then
  PLAN=$(mktemp "${TMPDIR:-/tmp}/zap-planilla-XXXXXX.yaml")
  sed "s|http://localhost:3000|$API_URL|g" docs/seguridad/zap/plan-autenticado.yaml > "$PLAN"
fi

ZAP_SH=${ZAP_SH:-}
if [ -z "$ZAP_SH" ]; then
  if [ -n "${ZAP_HOME:-}" ] && [ -f "$ZAP_HOME/zap.sh" ]; then
    ZAP_SH="$ZAP_HOME/zap.sh"
  else
    for base in "/c/Program Files/ZAP" "/c/Program Files (x86)/ZAP" "/opt/zaproxy"; do
      [ -d "$base" ] || continue
      candidato=$(find "$base" -maxdepth 3 -name zap.sh -type f 2>/dev/null | head -1)
      if [ -n "$candidato" ]; then
        ZAP_SH="$candidato"
        break
      fi
    done
  fi
fi
if [ -z "$ZAP_SH" ] || [ ! -f "$ZAP_SH" ]; then
  echo "ERROR: no se encontró zap.sh."
  echo "Instala OWASP ZAP (https://www.zaproxy.org/download/) o define ZAP_HOME, por ejemplo:"
  echo "  ZAP_HOME=\"/c/Program Files/ZAP/2.17.0\" bash docs/seguridad/ejecutar-zap.sh"
  echo "Alternativa sin instalación: bash docs/seguridad/ejecutar-zap-docker.sh"
  exit 1
fi

SESION=$(mktemp -d "${TMPDIR:-/tmp}/zap-sesion-XXXXXX")
trap 'rm -rf "$SESION"' EXIT

mkdir -p docs/evidencias/zap
LOG=docs/evidencias/zap/ejecucion-bloque4.log

echo "[4/5] Ejecutando ZAP: spider, escaneo pasivo y escaneo activo ..."
bash "$ZAP_SH" -cmd -dir "$SESION" -autorun "$PLAN" \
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