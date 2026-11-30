import com.kms.katalon.core.util.KeywordUtil

def tokenOperador = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'operador')
def respuesta = CustomKeywords.'seguridad.ApiCliente.subirPlanilla'(
    tokenOperador, CustomKeywords.'seguridad.ApiCliente.rutaPlanilla'(), '2026-10', 'Regular')

assert respuesta.codigo == 403 : "Se esperaba 403 y llegó ${respuesta.codigo}: ${respuesta.texto}"
assert respuesta.json?.codigo == 'sin_permiso' : "Código de error inesperado: ${respuesta.json?.codigo}"

KeywordUtil.markPassed('TC06: el rol OPERADOR no puede cargar planillas (403 sin_permiso)')