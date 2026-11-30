import com.kms.katalon.core.util.KeywordUtil

def respuesta = CustomKeywords.'seguridad.ApiCliente.loginDetalle'('155987654-1-2021', 'ana.contabilidad', 'demo1234')

assert respuesta.codigo == 403 : "Se esperaba 403 y llegó ${respuesta.codigo}: ${respuesta.texto}"
assert respuesta.json?.codigo == 'empresa_no_asignada' : "Código de error inesperado: ${respuesta.json?.codigo}"
assert !respuesta.json?.token : 'No debe emitirse token para una empresa no asignada'

KeywordUtil.markPassed('TC03: cuenta de la Empresa A rechazada al pedir el RUC de la Empresa B')