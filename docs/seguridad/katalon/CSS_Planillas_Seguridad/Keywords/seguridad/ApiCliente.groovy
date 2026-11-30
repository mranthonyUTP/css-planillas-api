package seguridad

import com.kms.katalon.core.annotation.Keyword
import com.kms.katalon.core.configuration.RunConfiguration
import groovy.json.JsonOutput
import groovy.json.JsonSlurper

import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.charset.StandardCharsets
import java.time.Duration

class ApiCliente {

    static final String RUC_A = '155123456-2-2020'
    static final String RUC_B = '155987654-1-2021'
    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build()
    static final JsonSlurper JSON = new JsonSlurper()

    static String apiUrl() {
        return System.getenv('API_URL') ?: 'http://localhost:3000'
    }

    @Keyword
    static String claveDemo() {
        return System.getenv('DEMO_PASSWORD') ?: 'demo1234'
    }

    static Map enviar(String metodo, String ruta, String token, String cuerpo, String origen) {
        def builder = HttpRequest.newBuilder(URI.create(apiUrl() + ruta)).timeout(Duration.ofSeconds(30))
        builder.header('Accept', 'application/json')
        if (origen) {
            builder.header('Origin', origen)
        }
        if (token) {
            builder.header('Authorization', 'Bearer ' + token)
        }
        if (cuerpo != null) {
            builder.header('Content-Type', 'application/json')
            builder.method(metodo, HttpRequest.BodyPublishers.ofString(cuerpo, StandardCharsets.UTF_8))
        } else {
            builder.method(metodo, HttpRequest.BodyPublishers.noBody())
        }
        def respuesta = HTTP.send(builder.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8))
        def cabeceras = [:]
        respuesta.headers().map().each { nombre, valores ->
            cabeceras[nombre.toLowerCase()] = valores.isEmpty() ? '' : valores[0]
        }
        def datos = null
        try {
            datos = respuesta.body() ? JSON.parseText(respuesta.body()) : null
        } catch (Throwable ignorado) {
            datos = null
        }
        return [codigo: respuesta.statusCode(), texto: respuesta.body(), json: datos, cabeceras: cabeceras]
    }

    @Keyword
    static Map llamar(String metodo, String ruta, String token, String cuerpo) {
        return enviar(metodo, ruta, token, cuerpo, null)
    }

    @Keyword
    static Map llamarConOrigen(String metodo, String ruta, String origen) {
        return enviar(metodo, ruta, null, null, origen)
    }

    @Keyword
    static Map loginDetalle(String ruc, String usuario, String clave) {
        def cuerpo = JsonOutput.toJson([ruc: ruc, usuario: usuario, clave: clave])
        return enviar('POST', '/auth/login', null, cuerpo, null)
    }

    @Keyword
    static String login(String ruc, String usuario) {
        def respuesta = loginDetalle(ruc, usuario, claveDemo())
        if (respuesta.codigo != 200) {
            throw new IllegalStateException("El inicio de sesión de ${usuario} falló: ${respuesta.codigo} ${respuesta.texto}")
        }
        return respuesta.json.token
    }

    static Map enviarMultipart(String token, byte[] contenido, String limite) {
        def builder = HttpRequest.newBuilder(URI.create(apiUrl() + '/planillas/validar')).timeout(Duration.ofSeconds(30))
        builder.header('Accept', 'application/json')
        builder.header('Authorization', 'Bearer ' + token)
        builder.header('Content-Type', 'multipart/form-data; boundary=' + limite)
        builder.POST(HttpRequest.BodyPublishers.ofByteArray(contenido))
        def respuesta = HTTP.send(builder.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8))
        def datos = null
        try {
            datos = JSON.parseText(respuesta.body())
        } catch (Throwable ignorado) {
            datos = null
        }
        return [codigo: respuesta.statusCode(), texto: respuesta.body(), json: datos]
    }

    @Keyword
    static Map subirPlanilla(String token, String rutaArchivo, String periodo, String tipo) {
        def archivo = new File(rutaArchivo)
        if (!archivo.isFile()) {
            throw new IllegalStateException("No existe el archivo de planilla: ${archivo.absolutePath}")
        }
        def limite = '----Katalon' + System.currentTimeMillis()
        def contenido = new ByteArrayOutputStream()
        contenido.write(("--${limite}\r\nContent-Disposition: form-data; name=\"periodo\"\r\n\r\n${periodo}\r\n").getBytes(StandardCharsets.UTF_8))
        contenido.write(("--${limite}\r\nContent-Disposition: form-data; name=\"tipo\"\r\n\r\n${tipo}\r\n").getBytes(StandardCharsets.UTF_8))
        contenido.write(("--${limite}\r\nContent-Disposition: form-data; name=\"archivo\"; filename=\"${archivo.name}\"\r\nContent-Type: text/csv\r\n\r\n").getBytes(StandardCharsets.UTF_8))
        contenido.write(archivo.bytes)
        contenido.write(("\r\n--${limite}--\r\n").getBytes(StandardCharsets.UTF_8))
        return enviarMultipart(token, contenido.toByteArray(), limite)
    }

    @Keyword
    static Map subirSinArchivo(String token, String periodo, String tipo) {
        def limite = '----Katalon' + System.currentTimeMillis()
        def contenido = new ByteArrayOutputStream()
        contenido.write(("--${limite}\r\nContent-Disposition: form-data; name=\"periodo\"\r\n\r\n${periodo}\r\n").getBytes(StandardCharsets.UTF_8))
        contenido.write(("--${limite}\r\nContent-Disposition: form-data; name=\"tipo\"\r\n\r\n${tipo}\r\n").getBytes(StandardCharsets.UTF_8))
        contenido.write(("--${limite}--\r\n").getBytes(StandardCharsets.UTF_8))
        return enviarMultipart(token, contenido.toByteArray(), limite)
    }

    @Keyword
    static String rutaPlanilla() {
        def indicada = System.getenv('PLANILLA_CSV')
        if (indicada) {
            return indicada
        }
        try {
            return new File(RunConfiguration.getProjectDir(), 'Data Files/planilla_correcta.csv').absolutePath
        } catch (Throwable ignorado) {
            return new File('Data Files/planilla_correcta.csv').absolutePath
        }
    }

    @Keyword
    static Map asegurarSerieA() {
        def token = login(RUC_A, 'ana.contabilidad')
        def lista = llamar('GET', '/planillas', token, null)
        if (lista.codigo != 200) {
            throw new IllegalStateException("No se pudo listar las planillas: ${lista.codigo} ${lista.texto}")
        }
        if (lista.json instanceof List && !lista.json.isEmpty()) {
            def primera = lista.json[0]
            def detalle = llamar('GET', '/planillas/' + primera.id, token, null)
            return [token: token, serie: primera.id, intento: detalle.json?.ultimoIntentoId, empresaRuc: primera.empresaRuc]
        }
        def subida = subirPlanilla(token, rutaPlanilla(), '2026-10', 'Regular')
        if (subida.codigo != 200) {
            throw new IllegalStateException("No se pudo crear la planilla de prueba: ${subida.codigo} ${subida.texto}")
        }
        return [token: token, serie: subida.json.serieId, intento: subida.json.id, empresaRuc: RUC_A]
    }
}