import com.kms.katalon.core.util.KeywordUtil

def respuesta = CustomKeywords.'seguridad.ApiCliente.llamar'('GET', '/salud', null, null)
assert respuesta.codigo == 200 : "La API no respondió 200 en /salud: ${respuesta.codigo}"

def cabeceras = respuesta.cabeceras
assert cabeceras['x-content-type-options'] == 'nosniff' : "X-Content-Type-Options: ${cabeceras['x-content-type-options']}"
assert cabeceras['x-frame-options'] == 'SAMEORIGIN' : "X-Frame-Options: ${cabeceras['x-frame-options']}"
assert cabeceras['content-security-policy']?.contains("default-src 'self'") : 'Falta o es débil la Content-Security-Policy'
assert cabeceras['strict-transport-security']?.contains('max-age=31536000') : 'Falta o es débil HSTS'
assert !cabeceras.containsKey('x-powered-by') : 'La API revela X-Powered-By'

KeywordUtil.markPassed('TC08: CSP, HSTS, nosniff, X-Frame-Options y sin X-Powered-By')