import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')
def carga = CustomKeywords.'flujo.FlujoBase.subir'(token, 'planilla_correcta.csv', '2026-10')
assert carga.codigo == 200 && carga.json.valida == true : "La carga de prueba no quedó válida: ${carga.texto}"

def envio = CustomKeywords.'flujo.FlujoBase.enviarOperador'(token, carga.json.serieId, carga.json.id)
assert envio.codigo == 200 : "Se esperaba 200 y llegó ${envio.codigo}: ${envio.texto}"
assert envio.json?.revisionInterna?.estado == 'PENDIENTE' : "Estado tras el envío: ${envio.json?.revisionInterna}"

KeywordUtil.markPassed('TC15: la planilla válida se envió y quedó PENDIENTE para el operador')
