import com.kms.katalon.core.util.KeywordUtil

def token = CustomKeywords.'seguridad.ApiCliente.login'('155123456-2-2020', 'ana.contabilidad')

def pdf = CustomKeywords.'flujo.FlujoBase.subir'(token, 'planilla_formato_no_admitido.pdf', '2026-10')
assert pdf.codigo == 400 : "Un PDF debía rechazarse con 400 y llegó ${pdf.codigo}: ${pdf.texto}"
assert pdf.json?.mensaje?.contains('Formato no admitido') : "Mensaje inesperado: ${pdf.json?.mensaje}"

def periodo = CustomKeywords.'flujo.FlujoBase.subir'(token, 'planilla_correcta.csv', '2026-13')
assert periodo.codigo == 400 : "El período 2026-13 debía rechazarse con 400 y llegó ${periodo.codigo}"
assert periodo.json?.mensaje?.contains('AAAA-MM') : "Mensaje inesperado: ${periodo.json?.mensaje}"

KeywordUtil.markPassed('TC16: archivo PDF y período 2026-13 rechazados con 400')
