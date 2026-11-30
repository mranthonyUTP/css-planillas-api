import com.kms.katalon.core.util.KeywordUtil
import groovy.json.JsonOutput

def contexto = CustomKeywords.'seguridad.ApiCliente.asegurarSerieA'()
assert contexto.empresaRuc == '155123456-2-2020' : "La serie de prueba no es de la Empresa A: ${contexto.empresaRuc}"
assert contexto.serie : 'No se obtuvo una serie de la Empresa A'
assert contexto.intento : 'No se obtuvo un intento de la Empresa A'

def tokenB = CustomKeywords.'seguridad.ApiCliente.login'('155987654-1-2021', 'empresa.dos')

def lectura = CustomKeywords.'seguridad.ApiCliente.llamar'('GET', '/planillas/' + contexto.serie, tokenB, null)
assert lectura.codigo in [403, 404] : "La Empresa B obtuvo ${lectura.codigo} al leer una serie de A"
assert lectura.json?.codigo == 'no_encontrado' : "Respuesta inesperada al leer: ${lectura.texto}"

def cargas = CustomKeywords.'seguridad.ApiCliente.llamar'('GET', '/cargas', tokenB, null)
assert cargas.codigo == 200 : "La bandeja de cargas devolvió ${cargas.codigo}"
assert cargas.json instanceof List : 'La bandeja de cargas no es una lista'
assert cargas.json.every { it.serieId != contexto.serie } : 'La bandeja de la Empresa B incluye una serie de la Empresa A'

def escritura = CustomKeywords.'seguridad.ApiCliente.llamar'('POST',
    '/planillas/' + contexto.serie + '/enviar-operador', tokenB,
    JsonOutput.toJson([intentoId: contexto.intento]))
assert escritura.codigo == 404 : "La Empresa B obtuvo ${escritura.codigo} al modificar una serie de A"
assert escritura.json?.codigo == 'no_encontrado' : "Respuesta inesperada al escribir: ${escritura.texto}"

KeywordUtil.markPassed('TC05: la Empresa B no puede leer ni modificar series de la Empresa A')