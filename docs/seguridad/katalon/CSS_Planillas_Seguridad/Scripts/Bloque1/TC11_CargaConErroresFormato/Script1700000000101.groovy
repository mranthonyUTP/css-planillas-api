import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')
def respuesta = CustomKeywords.'flujo.FlujoBase.subir'(token, 'planilla_con_errores.csv', '2026-10')

assert respuesta.codigo == 200 : "Se esperaba 200 y llegó ${respuesta.codigo}: ${respuesta.texto}"
def r = respuesta.json
assert r.valida == false : 'Una planilla con errores no puede quedar válida'
assert r.estructuraValida == true : 'Las columnas están completas; el problema son los valores'
assert r.filas == 5 : "Filas leídas: ${r.filas}"
assert r.filasConError == 4 : "Filas con error: ${r.filasConError}"
assert r.errores.size() == 5 : "Errores reportados: ${r.errores.size()}"
assert r.errores.every { it.fila && it.campo && it.containsKey('valor') && it.problema && it.solucion } : 'Cada error debe traer fila, campo, valor, problema y solución'

def cedula = r.errores.find { it.fila == 3 && it.campo == 'Cédula' }
assert cedula?.valor == '8-1234-' : "No se reportó la cédula incompleta de la fila 3: ${r.errores}"
def salario = r.errores.find { it.fila == 6 && it.campo == 'Salario devengado' }
assert salario?.valor == 'B/. 1100' : "No se reportó el salario con símbolo de la fila 6: ${r.errores}"

r.errores.each { KeywordUtil.logInfo("Fila ${it.fila} | ${it.campo} | ${it.valor} | ${it.problema}") }
KeywordUtil.markPassed('TC11: la planilla con errores queda no válida, con 5 errores en 4 filas y su solución')
