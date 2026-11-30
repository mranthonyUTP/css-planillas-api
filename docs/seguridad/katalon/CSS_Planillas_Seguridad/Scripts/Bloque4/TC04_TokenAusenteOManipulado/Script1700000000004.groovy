import com.kms.katalon.core.util.KeywordUtil

def sinToken = CustomKeywords.'seguridad.ApiCliente.llamar'('GET', '/planillas', null, null)
assert sinToken.codigo == 401 : "Sin token se esperaba 401 y llegó ${sinToken.codigo}"
assert sinToken.json?.codigo == 'no_autorizado' : "Código inesperado sin token: ${sinToken.json?.codigo}"

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')
def manipulado = CustomKeywords.'seguridad.ApiCliente.llamar'('GET', '/planillas', token + 'x', null)
assert manipulado.codigo == 401 : "Con token manipulado se esperaba 401 y llegó ${manipulado.codigo}"
assert manipulado.json?.codigo == 'no_autorizado' : "Código inesperado con token manipulado: ${manipulado.json?.codigo}"

KeywordUtil.markPassed('TC04: rutas protegidas rechazan token ausente y token manipulado')