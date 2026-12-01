package flujo

import com.kms.katalon.core.annotation.Keyword
import com.kms.katalon.core.configuration.RunConfiguration
import groovy.json.JsonOutput
import groovy.json.JsonSlurper
import seguridad.ApiCliente

import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.charset.StandardCharsets
import java.time.Duration

/** Bloque 1: carga (HU-05), reporte por fila (HU-06) y envío al operador (HU-12). */
class FlujoBase {

    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build()

    /** Ruta de un archivo de la carpeta Data Files del proyecto. */
    @Keyword
    static String archivo(String nombre) {
        try {
            return new File(RunConfiguration.getProjectDir(), 'Data Files/' + nombre).absolutePath
        } catch (Throwable ignorado) {
            return new File('Data Files/' + nombre).absolutePath
        }
    }

    /** Carga una planilla de Data Files como tipo Regular. */
    @Keyword
    static Map subir(String token, String nombreArchivo, String periodo) {
        return ApiCliente.subirPlanilla(token, archivo(nombreArchivo), periodo, 'Regular')
    }

    /** Envía un intento al operador. La API exige Idempotency-Key en este paso. */
    @Keyword
    static Map enviarOperador(String token, String serieId, String intentoId) {
        def clave = 'katalon-' + UUID.randomUUID().toString()
        def cuerpo = JsonOutput.toJson([intentoId: intentoId])
        def peticion = HttpRequest.newBuilder(URI.create(ApiCliente.apiUrl() + '/planillas/' + serieId + '/enviar-operador'))
            .timeout(Duration.ofSeconds(30))
            .header('Accept', 'application/json')
            .header('Authorization', 'Bearer ' + token)
            .header('Content-Type', 'application/json')
            .header('Idempotency-Key', clave)
            .POST(HttpRequest.BodyPublishers.ofString(cuerpo, StandardCharsets.UTF_8))
            .build()
        def respuesta = HTTP.send(peticion, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8))
        def datos = null
        try {
            datos = new JsonSlurper().parseText(respuesta.body())
        } catch (Throwable ignorado) {
            datos = null
        }
        return [codigo: respuesta.statusCode(), texto: respuesta.body(), json: datos]
    }
}
