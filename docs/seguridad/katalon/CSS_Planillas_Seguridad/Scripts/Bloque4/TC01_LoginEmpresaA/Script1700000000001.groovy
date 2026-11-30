import com.kms.katalon.core.util.KeywordUtil

def respuesta = CustomKeywords.'seguridad.ApiCliente.loginDetalle'('155123456-2-2020', 'ana.contabilidad', 'demo1234')

assert respuesta.codigo == 200 : "Se esperaba 200 y llegó ${respuesta.codigo}: ${respuesta.texto}"
assert respuesta.json?.token : 'La respuesta no incluye el token JWT'
assert respuesta.json?.rol == 'ELABORADOR' : "Rol inesperado: ${respuesta.json?.rol}"
assert respuesta.json?.empresa?.ruc == '155123456-2-2020' : 'El token no quedó asociado a la Empresa A'

KeywordUtil.markPassed('TC01: login de la Empresa A con token, rol ELABORADOR y RUC correcto')