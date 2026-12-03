import { randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import multer from 'multer';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { login, requiereAuth, requiereRol, rucsPermitidos } from './auth.js';
import { ErrorApi, solicitudInvalida, noEncontrado, noAutorizado, conflicto } from './errores.js';
import { leerPlanilla } from './validacion/lector.js';
import { validarPlanilla, NOMBRES_CAMPO } from '../../shared/reglas.js';
import { reglasActivas } from './validacion/flags.js';
import { crearMetricas } from './metricas.js';
import { resumirSerie } from './store/dominio.js';
import { compararIntentos } from '../../shared/planillas.js';
import { compararConPeriodoAnterior } from '../../shared/periodo-anterior.js';
import { contrastarPlanilla } from '../../shared/contraste.js';
import { revisionesPublicas } from '../../shared/revision-operador.js';
import { ACCIONES, ACCION_DE_REVISION, LISTA_ACCIONES, nuevaEntrada, entradaPublica } from './bitacora.js';

const PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;
const TIPOS = new Set(['Regular', 'Complementaria', 'Corrección']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function tokenValido(cabecera, esperado) {
  const a = Buffer.from(cabecera),
    b = Buffer.from(`Bearer ${esperado}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
const detallePublico = (serie) => ({
  ...resumirSerie(serie),
  intentos: serie.intentos,
  revisionesInternas: revisionesPublicas(serie),
});
const exigirUuid = (valor, mensaje) => {
  if (typeof valor !== 'string' || !UUID.test(valor)) throw solicitudInvalida(mensaje);
};

// HU-13: Rate limiting en memoria por empresa (RUC) o IP de origen para proteger la API contra abuso.
const CLAVES_MAXIMAS = 10_000;
function crearLimitadorTasa({ ventanaMs = 60_000, maxSolicitudes = 60, mensaje } = {}) {
  const registros = new Map();
  const depurar = (ahora) => {
    if (registros.size < CLAVES_MAXIMAS) return;
    for (const [clave, entrada] of registros) if (ahora >= entrada.reiniciaEn) registros.delete(clave);
    while (registros.size >= CLAVES_MAXIMAS) registros.delete(registros.keys().next().value);
  };
  return (req, res, next) => {
    if (req.path === '/salud' || maxSolicitudes <= 0) return next();
    const ahora = Date.now();
    const clave = req.usuario?.ruc ? `ruc:${req.usuario.ruc}` : `ip:${req.ip ?? 'local'}`;
    let entrada = registros.get(clave);
    if (!entrada || ahora >= entrada.reiniciaEn) {
      depurar(ahora);
      entrada = { conteo: 0, reiniciaEn: ahora + ventanaMs };
      registros.set(clave, entrada);
    }
    entrada.conteo += 1;
    const restantes = Math.max(0, maxSolicitudes - entrada.conteo);
    res.set('X-RateLimit-Limit', String(maxSolicitudes));
    res.set('X-RateLimit-Remaining', String(restantes));
    if (entrada.conteo > maxSolicitudes) {
      const esperarSeg = Math.max(1, Math.ceil((entrada.reiniciaEn - ahora) / 1000));
      res.set('Retry-After', String(esperarSeg));
      return res.status(429).json({
        mensaje:
          typeof mensaje === 'function'
            ? mensaje(esperarSeg)
            : `Demasiadas solicitudes para esta empresa. Intenta de nuevo en ${esperarSeg} segundos.`,
        codigo: 'limite_tasa_excedido',
      });
    }
    return next();
  };
}

export function crearApp({
  store,
  logger,
  reglasDesactivadas = config.reglasDesactivadas,
  metricas = crearMetricas(),
  tokenMetricas = config.metricasToken,
  limiteTasaMax = config.rateLimitMax,
  limiteLoginMax = config.rateLimitLoginMax,
}) {
  const activas = reglasActivas(reglasDesactivadas),
    app = express();
  app.disable('x-powered-by');
  // Solo se confía en X-Forwarded-For cuando hay un proxy real configurado (TRUST_PROXY).
  if (config.trustProxy > 0) app.set('trust proxy', config.trustProxy);
  app.use(metricas.middleware);
  app.use(helmet());
  app.use(
    cors({ origin: config.origenesPermitidos, allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'] }),
  );
  app.use(compression());
  app.use(express.json({ limit: '10kb' }));
  const limitarTasa = crearLimitadorTasa({ maxSolicitudes: limiteTasaMax });
  const limitarLogin = crearLimitadorTasa({
    maxSolicitudes: limiteLoginMax,
    mensaje: (segundos) => `Demasiados intentos de inicio de sesión. Intenta de nuevo en ${segundos} segundos.`,
  });
  if (logger)
    app.use(
      pinoHttp({
        logger,
        redact: ['req.headers.authorization'],
        genReqId: (req) => req.get('x-request-id') ?? randomUUID(),
      }),
    );
  const subida = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.tamanoMaximoMb * 1024 * 1024, files: 2, fields: 5 },
  });
  app.get('/salud', (_req, res) => res.json({ estado: 'ok', almacenamiento: store.tipo }));
  app.get('/metricas', limitarTasa, (req, res, next) => {
    if (!tokenMetricas) return next(noEncontrado('Ruta no encontrada.'));
    if (!tokenValido(req.get('authorization') ?? '', tokenMetricas)) throw noAutorizado('Token de métricas inválido.');
    res.type('text/plain; version=0.0.4').send(metricas.exponer({ almacenamiento: store.tipo }));
  });
  app.post('/auth/login', limitarLogin, (req, res) => login(req, res, store));
  // HU-39: cada acción importante deja una fila en la bitácora con el usuario que la hizo.
  const anotar = (req, accion, datos = {}) =>
    store.registrarBitacora(
      nuevaEntrada({
        empresaRuc: req.usuario.ruc,
        usuario: req.usuario.usuario,
        rol: req.usuario.rol,
        accion,
        ...datos,
      }),
    );
  app.get('/reglas', requiereAuth, limitarTasa, (_req, res) =>
    res.json(Object.entries(NOMBRES_CAMPO).map(([id, campo]) => ({ id, campo, activa: activas.has(id) }))),
  );
  app.post(
    '/planillas/validar',
    requiereAuth,
    limitarTasa,
    requiereRol('ELABORADOR'),
    subida.fields([
      { name: 'archivo', maxCount: 1 },
      { name: 'referencia', maxCount: 1 },
    ]),
    async (req, res) => {
      const { periodo, tipo, serieId } = req.body ?? {};
      const clave = (req.get('idempotency-key') ?? '').trim() || null;
      if (clave && !/^[A-Za-z0-9_-]{8,128}$/.test(clave))
        throw solicitudInvalida('La clave de idempotencia no es válida.');
      const principal = req.files?.archivo?.[0],
        referencia = req.files?.referencia?.[0];
      if (!principal) throw solicitudInvalida('Adjunta el archivo de la planilla en el campo "archivo".');
      if (!PERIODO.test(periodo ?? '')) throw solicitudInvalida('El período debe tener el formato AAAA-MM.');
      if (!TIPOS.has(tipo)) throw solicitudInvalida('El tipo debe ser Regular, Complementaria o Corrección.');
      if (serieId) exigirUuid(serieId, 'La serie de la corrección no es válida.');
      const sha256 = (archivo) => createHash('sha256').update(archivo.buffer).digest('hex');
      // HU-32: la clave solo puede devolver un intento previo si el contenido enviado es el mismo.
      const huella = createHash('sha256')
        .update(
          [
            periodo,
            tipo,
            serieId ?? '',
            principal.originalname,
            principal.size,
            sha256(principal),
            referencia ? `${referencia.originalname}:${sha256(referencia)}` : '',
          ].join('|'),
        )
        .digest('hex');
      if (clave) {
        const previo = await store.buscarIntentoPorClave({ empresaRuc: req.usuario.ruc, clave });
        if (previo) {
          if (previo.huella === huella) return res.json(previo.intento);
          throw conflicto(
            'La clave de idempotencia ya se usó con otro contenido. Usa una clave nueva.',
            'clave_reutilizada',
          );
        }
      }
      const archivo = principal.originalname.slice(0, 200);
      const resultado = validarPlanilla(await leerPlanilla(archivo, principal.buffer), activas, { periodo });
      const contraste = contrastarPlanilla(
        resultado,
        referencia
          ? validarPlanilla(await leerPlanilla(referencia.originalname, referencia.buffer), activas, { periodo })
          : undefined,
        referencia?.originalname.slice(0, 200),
      );
      const intento = {
        ...resultado,
        contraste,
        id: randomUUID(),
        empresaRuc: req.usuario.ruc,
        empresaNombre: req.usuario.empresa,
        usuario: req.usuario.usuario,
        archivo,
        periodo,
        tipo,
        totalSalarios: Math.round(resultado.totalSalarios * 100) / 100,
        valida: resultado.errores.length === 0,
        validadaEn: new Date().toISOString(),
        formato: resultado.formato ?? 'demo-5-columnas',
        trabajadores: resultado.trabajadores ?? [],
      };
      const guardado = await store.guardarIntento({
        serieId: serieId || undefined,
        intento,
        clave: clave ?? undefined,
        huella,
      });
      // Si otro reintento con la misma clave ganó la carrera, el intento devuelto es el previo: no se repite.
      if (guardado.id === intento.id) {
        await store.guardarArchivo({
          intentoId: guardado.id,
          empresaRuc: req.usuario.ruc,
          nombre: archivo,
          tipo: principal.mimetype || 'application/octet-stream',
          contenido: principal.buffer,
        });
        const errores = intento.errores.length;
        await anotar(req, ACCIONES.CARGA, {
          serieId: guardado.serieId,
          intentoId: guardado.id,
          detalle: `${archivo} | período ${periodo} | ${tipo} | ${errores ? `${errores} error(es)` : 'sin errores'}`,
        });
      }
      res.json(guardado);
    },
  );
  app.get('/planillas', requiereAuth, limitarTasa, async (req, res) =>
    res.json(await store.listarPlanillas(rucsPermitidos(req.usuario))),
  );
  const obtenerSerie = async (req) => {
    exigirUuid(req.params.id, 'El identificador de la planilla no es válido.');
    const serie = await store.obtenerPlanilla(req.params.id, rucsPermitidos(req.usuario));
    if (!serie) throw noEncontrado('No encontramos esa planilla.');
    return serie;
  };
  app.get('/planillas/:id/comparar', requiereAuth, limitarTasa, async (req, res) => {
    const serie = await obtenerSerie(req),
      { anterior, actual } = req.query;
    exigirUuid(anterior, 'Selecciona el intento anterior.');
    exigirUuid(actual, 'Selecciona el intento posterior.');
    const antes = serie.intentos.find((i) => i.id === anterior),
      despues = serie.intentos.find((i) => i.id === actual);
    if (!antes || !despues) throw noEncontrado('No encontramos esos intentos en esta planilla.');
    if (antes.numero >= despues.numero) throw solicitudInvalida('El primer intento debe ser anterior al posterior.');
    res.json(compararIntentos(antes, despues));
  });
  app.get('/planillas/:id/periodo-anterior', requiereAuth, limitarTasa, async (req, res) => {
    const serie = await obtenerSerie(req);
    const anterior = await store.obtenerSerieAnterior({
      id: serie.id,
      empresaRuc: serie.empresaRuc,
      tipo: serie.tipo,
      periodo: serie.periodo,
    });
    res.json(compararConPeriodoAnterior(serie, anterior));
  });
  app.get('/planillas/:id', requiereAuth, limitarTasa, async (req, res) =>
    res.json(detallePublico(await obtenerSerie(req))),
  );
  // Archivo original del intento: solo para empresas con acceso a la planilla.
  app.get('/planillas/:id/intentos/:intentoId/archivo', requiereAuth, limitarTasa, async (req, res) => {
    exigirUuid(req.params.intentoId, 'El intento no es válido.');
    const serie = await obtenerSerie(req);
    if (!serie.intentos.some((intento) => intento.id === req.params.intentoId))
      throw noEncontrado('No encontramos ese intento en esta planilla.');
    const archivo = await store.obtenerArchivo({
      intentoId: req.params.intentoId,
      empresaRuc: serie.empresaRuc,
    });
    if (!archivo) throw noEncontrado('El archivo original no está disponible para este intento.');
    const nombre = archivo.nombre.replace(/[\r\n"\\]/g, '_');
    const ascii = nombre.replace(/[^\x20-\x7e]/g, '_');
    const utf8 = encodeURIComponent(nombre).replace(
      /['()*!]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    res.set({
      'Content-Type': /\.csv$/i.test(nombre)
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`,
      'Cache-Control': 'private, no-store',
    });
    await anotar(req, ACCIONES.DESCARGA, {
      serieId: serie.id,
      intentoId: req.params.intentoId,
      detalle: archivo.nombre,
    });
    res.send(archivo.contenido);
  });
  const revisar = (enviar) => async (req, res) => {
    exigirUuid(req.params.id, 'La planilla no es válida.');
    const { intentoId, decision, motivo = '' } = req.body ?? {};
    exigirUuid(intentoId, 'El intento no es válido.');
    if (!enviar && !['autorizar', 'devolver'].includes(decision))
      throw solicitudInvalida('Selecciona autorizar o devolver.');
    try {
      const id = randomUUID();
      const accion = enviar ? 'enviar-operador' : `${decision}-operador`;
      const serie = await store.revisarOperador({
        idSerie: req.params.id,
        rucs: rucsPermitidos(req.usuario),
        intentoId,
        accion,
        motivo,
        usuario: req.usuario.usuario,
        rol: enviar ? 'ELABORADOR' : 'OPERADOR',
        clave: req.get('idempotency-key'),
        id,
        fecha: new Date().toISOString(),
      });
      // Un reintento con la misma clave devuelve el evento ya guardado: solo se anota si el evento es nuevo.
      if (serie.eventos.some((e) => e.id === id))
        await anotar(req, ACCION_DE_REVISION[accion], {
          serieId: serie.id,
          intentoId,
          detalle: accion === 'devolver-operador' ? `Motivo: ${String(motivo).trim()}` : `Período ${serie.periodo}`,
        });
      res.json(detallePublico(serie));
    } catch (err) {
      if (err.estado) throw new ErrorApi(err.estado, err.message, err.codigo);
      throw err;
    }
  };
  app.post('/planillas/:id/enviar-operador', requiereAuth, limitarTasa, requiereRol('ELABORADOR'), revisar(true));
  app.post('/planillas/:id/decision-operador', requiereAuth, limitarTasa, requiereRol('OPERADOR'), revisar(false));
  app.get('/cargas', requiereAuth, limitarTasa, async (req, res) =>
    res.json(await store.listarCargas(rucsPermitidos(req.usuario))),
  );
  // HU-39: bitácora de solo lectura. Solo el Operador la consulta y solo ve su empresa.
  // No hay rutas para editarla ni borrarla.
  app.get('/bitacora', requiereAuth, limitarTasa, requiereRol('OPERADOR'), async (req, res) => {
    const { serieId, accion, limite } = req.query;
    if (serieId) exigirUuid(serieId, 'La planilla del filtro no es válida.');
    if (accion && !LISTA_ACCIONES.includes(accion)) throw solicitudInvalida('La acción del filtro no existe.');
    const cantidad = limite === undefined ? 200 : Number(limite);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 500)
      throw solicitudInvalida('El límite debe ser un número entre 1 y 500.');
    const entradas = await store.listarBitacora({
      rucs: rucsPermitidos(req.usuario),
      serieId: serieId || undefined,
      accion: accion || undefined,
      limite: cantidad,
    });
    res.json({ acciones: LISTA_ACCIONES, entradas: entradas.map(entradaPublica) });
  });
  app.use((_req, _res, next) => next(noEncontrado('Ruta no encontrada.')));
  app.use((err, req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE')
        return res.status(413).json({ mensaje: `El archivo supera ${config.tamanoMaximoMb} MB.`, codigo: err.code });
      if (err.code === 'LIMIT_FIELD_VALUE')
        return res.status(413).json({ mensaje: 'La solicitud supera el tamaño permitido.', codigo: err.code });
      return res.status(400).json({ mensaje: 'La carga del archivo no es válida.', codigo: err.code });
    }
    if (err.type === 'entity.too.large')
      return res
        .status(413)
        .json({ mensaje: 'El cuerpo de la solicitud es demasiado grande.', codigo: 'cuerpo_demasiado_grande' });
    if (err.type === 'entity.parse.failed')
      return res.status(400).json({ mensaje: 'El cuerpo de la solicitud no es JSON válido.', codigo: 'json_invalido' });
    if (err instanceof ErrorApi) return res.status(err.estado).json({ mensaje: err.message, codigo: err.codigo });
    req.log?.error({ err }, 'Error no controlado');
    res.status(500).json({ mensaje: 'Ocurrió un error inesperado. Intenta de nuevo.', codigo: 'error_interno' });
  });
  return app;
}
