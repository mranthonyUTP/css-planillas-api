import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155987654-1-2021', 'empresa.dos')

def estados = []
def restantes = []
def ultima = null

for (int i = 1; i <= 8; i++) {
    def respuesta = CustomKeywords.'seguridad.ApiCliente.llamar'('GET', '/cargas', token, null)
    estados << respuesta.codigo
    restantes << (respuesta.cabeceras['x-ratelimit-remaining'] ?: '').toString()
    KeywordUtil.logInfo("Petición ${i}: HTTP ${respuesta.codigo} | X-RateLimit-Remaining=${respuesta.cabeceras['x-ratelimit-remaining']} | Retry-After=${respuesta.cabeceras['retry-after']}")
    ultima = respuesta
}

assert ultima.cabeceras['x-ratelimit-limit'] == '5' : "Configura RATE_LIMIT_MAX=5 y reinicia la API antes de esta suite. Límite actual: ${ultima.cabeceras['x-ratelimit-limit']}"
assert estados[0..4] == [200, 200, 200, 200, 200] : "Se esperaban 5 respuestas 200 al inicio: ${estados}"
assert restantes[0..4] == ['4', '3', '2', '1', '0'] : "Cabecera X-RateLimit-Remaining inesperada: ${restantes}"
assert estados[5..7] == [429, 429, 429] : "Se esperaban 429 desde la sexta petición: ${estados}"
assert ultima.json?.codigo == 'limite_tasa_excedido' : "Código inesperado en el 429: ${ultima.json?.codigo}"

def retry = ultima.cabeceras['retry-after']
assert retry && retry.isInteger() && retry.toInteger() > 0 : "Falta Retry-After o no es válido: ${retry}"

KeywordUtil.markPassed('TC10: 5 peticiones con 200 y contador descendente; desde la sexta, 429 con Retry-After')