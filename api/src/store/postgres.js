// Misma interfaz y reglas que memoria.js. Intentos y eventos se agregan sin reescribirlos.
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { aplicarRevisionOperador } from '../../../shared/revision-operador.js';
import { estadoIntento } from '../../../shared/estado.js';
import { conflicto, noEncontrado } from '../errores.js';
import { crearSerie, agregarIntento, resumirSerie, intentoConEstado } from './dominio.js';
import { config } from '../config.js';
import { usuariosIniciales, cuentaPublica, MAX_INTENTOS, MINUTOS_BLOQUEO } from '../usuarios.js';

const ACCIONES_REVISION = "('enviar-operador', 'autorizar-operador', 'devolver-operador')";
// Los listados leen solo el encabezado de la serie, el último intento y la última revisión:
// traer el historial completo con todos sus trabajadores cuesta más a medida que crece el uso.
// El intento se proyecta sin `trabajadores`; el resumen y el estado solo usan sus campos superiores.
const LISTA_SERIES = `
  SELECT s.snapshot AS serie,
         (SELECT i.snapshot - 'trabajadores' FROM planilla_intentos i
           WHERE i.serie_id = s.id ORDER BY i.numero DESC LIMIT 1) AS ultimo_intento,
         (SELECT count(*)::int FROM planilla_intentos i WHERE i.serie_id = s.id) AS numero_intentos,
         (SELECT e.snapshot FROM planilla_eventos e
           WHERE e.serie_id = s.id AND e.snapshot->>'accion' IN ${ACCIONES_REVISION}
           ORDER BY e.numero DESC LIMIT 1) AS ultima_revision
  FROM planilla_series s
  WHERE s.empresa_ruc = ANY($1::text[])
  ORDER BY s.actualizada_en DESC, s.id`;
const LISTA_CARGAS = `
  SELECT e.snapshot AS evento, s.id AS serie_id, s.snapshot->>'periodo' AS periodo,
         (i.snapshot - 'trabajadores') AS intento
  FROM planilla_eventos e
  JOIN planilla_series s ON s.id = e.serie_id
  LEFT JOIN planilla_intentos i ON i.id = e.intento_id
  WHERE s.empresa_ruc = ANY($1::text[]) AND e.snapshot->>'accion' = 'carga'
  ORDER BY e.fecha DESC, e.numero DESC
  LIMIT 500`;

const DETALLE = `s.snapshot || jsonb_build_object(
  'intentos', COALESCE((SELECT jsonb_agg(i.snapshot ORDER BY i.numero)
    FROM planilla_intentos i WHERE i.serie_id = s.id), '[]'::jsonb),
  'eventos', COALESCE((SELECT jsonb_agg(e.snapshot ORDER BY e.numero)
    FROM planilla_eventos e WHERE e.serie_id = s.id), '[]'::jsonb)
) AS detalle`;
const cabecera = ({ intentos, eventos, ...serie }) => serie;
const COLUMNAS_USUARIO =
  'usuario, nombre, clave_hash, rol, empresa_ruc, empresa_nombre, activo, intentos_fallidos, bloqueado_hasta';
const aCuenta = (r) => ({
  usuario: r.usuario,
  nombre: r.nombre,
  claveHash: r.clave_hash,
  rol: r.rol,
  empresaRuc: r.empresa_ruc,
  empresaNombre: r.empresa_nombre,
  activo: r.activo,
  intentosFallidos: r.intentos_fallidos,
  bloqueadoHasta: r.bloqueado_hasta ? r.bloqueado_hasta.toISOString() : null,
});

export async function crearStorePostgres(url, { claveInicial = config.demoClave } = {}) {
  const pool = new pg.Pool({ connectionString: url });
  try {
    const esquema = await readFile(new URL('./esquema.sql', import.meta.url), 'utf8');
    const cliente = await pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query('SELECT pg_advisory_xact_lock(903215, 1)');
      await cliente.query(esquema);
      // Cuentas iniciales: solo se insertan si no existen, así no se pisan cambios hechos en la base.
      for (const u of usuariosIniciales(claveInicial))
        await cliente.query(
          `INSERT INTO usuarios (usuario, nombre, clave_hash, rol, empresa_ruc, empresa_nombre)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (usuario) DO NOTHING`,
          [u.usuario, u.nombre, u.claveHash, u.rol, u.empresaRuc, u.empresaNombre],
        );
      await cliente.query('COMMIT');
    } catch (error) {
      await cliente.query('ROLLBACK');
      throw error;
    } finally {
      cliente.release();
    }
  } catch (error) {
    await pool.end();
    throw error;
  }

  async function transaccion(operacion) {
    const cliente = await pool.connect();
    try {
      await cliente.query('BEGIN');
      const resultado = await operacion(cliente);
      await cliente.query('COMMIT');
      return resultado;
    } catch (error) {
      await cliente.query('ROLLBACK');
      if (error.code === '23505') throw conflicto('El intento o la decisión ya existe.', 'registro_existente');
      throw error;
    } finally {
      cliente.release();
    }
  }

  async function obtenerPlanilla(id, rucs, cliente = pool) {
    const { rows } = await cliente.query(
      `SELECT ${DETALLE} FROM planilla_series s WHERE s.id = $1 AND s.empresa_ruc = ANY($2::text[])`,
      [id, rucs],
    );
    return rows[0]?.detalle ?? null;
  }

  async function bloquearSerie(cliente, id, rucs) {
    const { rowCount } = await cliente.query(
      'SELECT id FROM planilla_series WHERE id = $1 AND empresa_ruc = ANY($2::text[]) FOR UPDATE',
      [id, rucs],
    );
    if (!rowCount) throw noEncontrado('No encontramos esa planilla.');
    // La relectura después del bloqueo incorpora los cambios ya confirmados por otra conexión.
    return obtenerPlanilla(id, rucs, cliente);
  }

  async function persistir(cliente, serie, original) {
    if (original)
      await cliente.query('UPDATE planilla_series SET estado = $2, actualizada_en = $3, snapshot = $4 WHERE id = $1', [
        serie.id,
        serie.estado,
        serie.actualizadaEn,
        JSON.stringify(cabecera(serie)),
      ]);
    else
      await cliente.query(
        `INSERT INTO planilla_series (id, empresa_ruc, estado, creada_en, actualizada_en, snapshot)
       VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          serie.id,
          serie.empresaRuc,
          serie.estado,
          serie.creadaEn,
          serie.actualizadaEn,
          JSON.stringify(cabecera(serie)),
        ],
      );
    for (const intento of serie.intentos.slice(original?.intentos.length ?? 0))
      await cliente.query('INSERT INTO planilla_intentos (id, serie_id, numero, snapshot) VALUES ($1, $2, $3, $4)', [
        intento.id,
        serie.id,
        intento.numero,
        JSON.stringify(intento),
      ]);
    const anteriores = original?.eventos.length ?? 0;
    for (const [indice, evento] of serie.eventos.slice(anteriores).entries())
      await cliente.query(
        `INSERT INTO planilla_eventos (id, serie_id, intento_id, numero, fecha, clave, snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          evento.id,
          serie.id,
          evento.intentoId,
          anteriores + indice + 1,
          evento.fecha,
          evento.clave ?? null,
          JSON.stringify(evento),
        ],
      );
  }

  const buscarClave = (ejecutor, empresaRuc, clave) =>
    ejecutor.query(
      'SELECT serie_id, intento_id, huella FROM cargas_idempotencia WHERE empresa_ruc = $1 AND clave = $2',
      [empresaRuc, clave],
    );

  return {
    tipo: 'postgres',
    async buscarIntentoPorClave({ empresaRuc, clave }) {
      const { rows } = await buscarClave(pool, empresaRuc, clave);
      if (!rows[0]) return null;
      const serie = await obtenerPlanilla(rows[0].serie_id, [empresaRuc]);
      const intento = serie && intentoConEstado(serie, rows[0].intento_id);
      return intento ? { intento, huella: rows[0].huella } : null;
    },
    async guardarIntento({ serieId, intento, clave, huella }) {
      return transaccion(async (cliente) => {
        if (clave) {
          // HU-32: el bloqueo por empresa y clave evita que dos reintentos simultáneos creen dos series.
          await cliente.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
            `carga:${intento.empresaRuc}:${clave}`,
          ]);
          const { rows } = await buscarClave(cliente, intento.empresaRuc, clave);
          if (rows[0]) {
            if (rows[0].huella !== huella)
              throw conflicto(
                'La clave de idempotencia ya se usó con otro contenido. Usa una clave nueva.',
                'clave_reutilizada',
              );
            const serie = await obtenerPlanilla(rows[0].serie_id, [intento.empresaRuc], cliente);
            const previo = serie && intentoConEstado(serie, rows[0].intento_id);
            if (previo) return previo;
          }
        }
        const original = serieId ? await bloquearSerie(cliente, serieId, [intento.empresaRuc]) : null;
        const serie = agregarIntento(original ?? crearSerie(intento), intento);
        await persistir(cliente, serie, original);
        if (clave)
          await cliente.query(
            'INSERT INTO cargas_idempotencia (empresa_ruc, clave, serie_id, intento_id, huella) VALUES ($1, $2, $3, $4, $5)',
            [serie.empresaRuc, clave, serie.id, serie.intentos.at(-1).id, huella],
          );
        return { ...structuredClone(serie.intentos.at(-1)), estado: serie.estado };
      });
    },
    async listarPlanillas(rucs) {
      const { rows } = await pool.query(LISTA_SERIES, [rucs]);
      return rows.map(({ serie, ultimo_intento, numero_intentos, ultima_revision }) =>
        resumirSerie(
          {
            ...serie,
            intentos: ultimo_intento ? [ultimo_intento] : [],
            eventos: ultima_revision ? [ultima_revision] : [],
          },
          numero_intentos,
        ),
      );
    },
    obtenerPlanilla,
    async guardarArchivo({ intentoId, empresaRuc, nombre, tipo, contenido }) {
      await pool.query(
        `INSERT INTO planilla_archivos (intento_id, empresa_ruc, nombre, tipo, tamano, contenido)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (intento_id) DO NOTHING`,
        [intentoId, empresaRuc, nombre, tipo, contenido.length, contenido],
      );
    },
    async obtenerArchivo({ intentoId, empresaRuc }) {
      const { rows } = await pool.query(
        'SELECT nombre, tipo, contenido FROM planilla_archivos WHERE intento_id = $1 AND empresa_ruc = $2',
        [intentoId, empresaRuc],
      );
      return rows[0] ?? null;
    },
    async obtenerSerieAnterior({ id, empresaRuc, tipo, periodo }) {
      const { rows } = await pool.query(
        `SELECT ${DETALLE} FROM planilla_series s
         WHERE s.empresa_ruc = $1 AND s.id <> $2 AND s.snapshot->>'tipo' = $3 AND s.snapshot->>'periodo' < $4
         ORDER BY s.snapshot->>'periodo' DESC, s.actualizada_en DESC, s.id LIMIT 1`,
        [empresaRuc, id, tipo, periodo],
      );
      return rows[0]?.detalle ?? null;
    },
    async revisarOperador(entrada) {
      return transaccion(async (cliente) => {
        const original = await bloquearSerie(cliente, entrada.idSerie, entrada.rucs);
        const serie = aplicarRevisionOperador(original, entrada);
        if (serie.eventos.length !== original.eventos.length) await persistir(cliente, serie, original);
        return serie;
      });
    },
    async listarCargas(rucs) {
      const { rows } = await pool.query(LISTA_CARGAS, [rucs]);
      return rows.map(({ evento, serie_id, periodo, intento }) => ({
        id: evento.id,
        fecha: evento.fecha,
        usuario: evento.usuario,
        periodo,
        archivo: intento?.archivo ?? '',
        serieId: serie_id,
        intentoId: evento.intentoId,
        tipo: 'Pre-validación',
        resultado: intento ? estadoIntento(intento) : null,
      }));
    },
    async buscarUsuario(usuario) {
      const { rows } = await pool.query(`SELECT ${COLUMNAS_USUARIO} FROM usuarios WHERE usuario = $1`, [usuario]);
      return rows[0] ? aCuenta(rows[0]) : null;
    },
    // Un solo UPDATE suma el intento y, si llega al máximo, bloquea: dos intentos simultáneos no se pierden.
    async registrarFallo(usuario) {
      const { rows } = await pool.query(
        `UPDATE usuarios SET
           intentos_fallidos = CASE WHEN intentos_fallidos + 1 >= $2 THEN 0 ELSE intentos_fallidos + 1 END,
           bloqueado_hasta = CASE WHEN intentos_fallidos + 1 >= $2
                                  THEN now() + make_interval(mins => $3) ELSE bloqueado_hasta END
         WHERE usuario = $1 RETURNING ${COLUMNAS_USUARIO}`,
        [usuario, MAX_INTENTOS, MINUTOS_BLOQUEO],
      );
      return aCuenta(rows[0]);
    },
    async registrarIngreso(usuario) {
      await pool.query('UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE usuario = $1', [
        usuario,
      ]);
    },
    async crearUsuario(c) {
      try {
        await pool.query(
          `INSERT INTO usuarios (usuario, nombre, clave_hash, rol, empresa_ruc, empresa_nombre)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [c.usuario, c.nombre, c.claveHash, c.rol, c.empresaRuc, c.empresaNombre],
        );
      } catch (error) {
        if (error.code === '23505') throw conflicto('Ese usuario ya existe.', 'usuario_existente');
        throw error;
      }
    },
    async desbloquearUsuario(usuario) {
      const { rowCount } = await pool.query(
        'UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE usuario = $1',
        [usuario],
      );
      return rowCount > 0;
    },
    async listarUsuarios() {
      const { rows } = await pool.query(`SELECT ${COLUMNAS_USUARIO} FROM usuarios ORDER BY usuario`);
      return rows.map((r) => cuentaPublica(aCuenta(r)));
    },
    async registrarBitacora(e) {
      await pool.query(
        `INSERT INTO bitacora (id, fecha, empresa_ruc, usuario, rol, accion, serie_id, intento_id, detalle)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [e.id, e.fecha, e.empresaRuc, e.usuario, e.rol, e.accion, e.serieId, e.intentoId, e.detalle],
      );
    },
    async listarBitacora({ rucs, serieId, accion, limite = 200 }) {
      const { rows } = await pool.query(
        `SELECT id, fecha, empresa_ruc, usuario, rol, accion, serie_id, intento_id, detalle
         FROM bitacora
         WHERE empresa_ruc = ANY($1::text[])
           AND ($2::uuid IS NULL OR serie_id = $2)
           AND ($3::text IS NULL OR accion = $3)
         ORDER BY fecha DESC, numero DESC
         LIMIT $4`,
        [rucs, serieId ?? null, accion ?? null, limite],
      );
      return rows.map((r) => ({
        id: r.id,
        fecha: r.fecha.toISOString(),
        empresaRuc: r.empresa_ruc,
        usuario: r.usuario,
        rol: r.rol,
        accion: r.accion,
        serieId: r.serie_id,
        intentoId: r.intento_id,
        detalle: r.detalle,
      }));
    },
    async cerrar() {
      await pool.end();
    },
  };
}
