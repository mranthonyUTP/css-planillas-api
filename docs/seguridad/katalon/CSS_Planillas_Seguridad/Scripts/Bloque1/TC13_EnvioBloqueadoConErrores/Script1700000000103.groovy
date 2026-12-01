import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')
def carga = CustomKeywords.'flujo.FlujoBase.subir'(token, 'planilla_con_errores.csv', '2026-10')
assert carga.codigo == 200 && carga.json.valida == false : "La carga de prueba no quedó con errores: ${carga.texto}"

def envio = CustomKeywords.'flujo.FlujoBase.enviarOperador'(token, carga.json.serieId, carga.json.id)
assert envio.codigo == 409 : "El envío de una planilla con errores debía bloquearse con 409 y llegó ${envio.codigo}: ${envio.texto}"
assert envio.json?.codigo == 'intento_no_valido' : "Código inesperado: ${envio.json?.codigo}"

def detalle = CustomKeywords.'seguridad.ApiCliente.llamar'('GET', '/planillas/' + carga.json.serieId, token, null)
assert detalle.json?.revisionInterna?.estado == 'SIN_ENVIAR' : "La planilla cambió de estado: ${detalle.json?.revisionInterna}"
assert detalle.json?.estado == 'FORMATO_INVALIDO' : "Estado de la planilla: ${detalle.json?.estado}"

KeywordUtil.markPassed("TC13: envío bloqueado (409 ${envio.json?.mensaje}); la planilla sigue SIN_ENVIAR")
