import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')
def respuesta = CustomKeywords.'flujo.FlujoBase.subir'(token, 'planilla_correcta.csv', '2026-10')

assert respuesta.codigo == 200 : "Se esperaba 200 y llegó ${respuesta.codigo}: ${respuesta.texto}"
def r = respuesta.json
assert r.valida == true : "La planilla correcta quedó no válida: ${r.errores}"
assert r.estructuraValida == true : 'La estructura debía ser válida'
assert r.errores.isEmpty() : "No debía haber errores: ${r.errores}"
assert r.filas == 5 && r.filasConError == 0 : "Filas: ${r.filas}, con error: ${r.filasConError}"
assert r.totalSalarios == 5680.5 : "Total de salarios: ${r.totalSalarios}"
assert r.serieId && r.id : 'La API debía devolver la serie y el intento creados'

KeywordUtil.markPassed('TC14: carga válida, 5 filas sin errores y total de salarios B/. 5,680.50')
