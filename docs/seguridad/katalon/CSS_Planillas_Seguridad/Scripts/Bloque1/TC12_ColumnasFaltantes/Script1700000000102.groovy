import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')
def respuesta = CustomKeywords.'flujo.FlujoBase.subir'(token, 'planilla_columnas_faltantes.csv', '2026-10')

assert respuesta.codigo == 200 : "Se esperaba 200 y llegó ${respuesta.codigo}: ${respuesta.texto}"
def r = respuesta.json
assert r.estructuraValida == false : 'Faltan columnas: la estructura no puede quedar válida'
assert r.valida == false : 'Un archivo sin columnas obligatorias no puede quedar válido'

def ausentes = r.errores.findAll { it.valor == '(columna ausente)' }*.campo
assert ausentes.containsAll(['Salario devengado', 'Días laborados', 'Código de ocupación']) : "Columnas ausentes reportadas: ${ausentes}"

KeywordUtil.markPassed("TC12: estructura inválida con columnas ausentes ${ausentes}")
