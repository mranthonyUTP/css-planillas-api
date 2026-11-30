import com.kms.katalon.core.util.KeywordUtil

def respuesta = CustomKeywords.'seguridad.ApiCliente.loginDetalle'('155123456-2-2020', 'ana.contabilidad', 'clave-incorrecta')

assert respuesta.codigo == 401 : "Se esperaba 401 y llegó ${respuesta.codigo}: ${respuesta.texto}"
assert respuesta.json?.codigo == 'no_autorizado' : "Código de error inesperado: ${respuesta.json?.codigo}"
assert !respuesta.json?.token : 'La API no debe emitir token con credenciales inválidas'

KeywordUtil.markPassed('TC02: credenciales inválidas rechazadas con 401 y sin token')