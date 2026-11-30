import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')
def respuesta = CustomKeywords.'seguridad.ApiCliente.subirSinArchivo'(token, '2026-10', 'Regular')

assert respuesta.codigo == 400 : "Se esperaba 400 y llegó ${respuesta.codigo}: ${respuesta.texto}"
assert respuesta.json?.codigo == 'solicitud_invalida' : "Código de error inesperado: ${respuesta.json?.codigo}"
assert respuesta.json?.mensaje?.contains('archivo') : "El mensaje no indica el archivo faltante: ${respuesta.json?.mensaje}"

KeywordUtil.markPassed('TC07: la carga sin archivo se rechaza con 400 solicitud_invalida')