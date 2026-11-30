import com.kms.katalon.core.util.KeywordUtil

def malo = CustomKeywords.'seguridad.ApiCliente.llamarConOrigen'('GET', '/salud', 'https://evil.example')
assert malo.codigo == 200 : "La consulta con origen no permitido devolvió ${malo.codigo}"
assert !malo.cabeceras.containsKey('access-control-allow-origin') : 'La API reflejó un origen no permitido'

def bueno = CustomKeywords.'seguridad.ApiCliente.llamarConOrigen'('GET', '/salud', 'http://localhost:5173')
assert bueno.cabeceras['access-control-allow-origin'] == 'http://localhost:5173' : "Origen permitido no autorizado: ${bueno.cabeceras['access-control-allow-origin']}"

KeywordUtil.markPassed('TC09: CORS autoriza solo el portal y no refleja orígenes desconocidos')