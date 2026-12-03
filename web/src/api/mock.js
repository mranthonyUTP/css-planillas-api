import { aplicarRevisionOperador, revisionDeIntento, revisionesPublicas } from '../../../shared/revision-operador.js';
// Demostración local. Los permisos productivos y el aislamiento real se aplican en la API.
import { leerArchivo } from '../validacion/archivo.js';
import { validarPlanilla, COLUMNAS_OBLIGATORIAS, NOMBRES_CAMPO } from '../validacion/reglas.js';
import { compararIntentos } from '../../../shared/planillas.js';
import { compararConPeriodoAnterior, serieAnteriorMasReciente } from '../../../shared/periodo-anterior.js';
import { contrastarPlanilla } from '../../../shared/contraste.js';
import { estadoIntento } from '../../../shared/estado.js';
const CLAVE = 'portal-planillas-demo-v3';
const EMPRESAS = [
  { ruc: '155123456-2-2020', nombre: 'Distribuidora Istmeña, S.A.' },
  { ruc: '155987654-1-2021', nombre: 'Comercial Bahía Azul, S.A.' },
];
const CUENTAS = {
  'ana.contabilidad': ['ELABORADOR', 0],
  elaborador: ['ELABORADOR', 0],
  'empresa.dos': ['ELABORADOR', 1],
  operador: ['OPERADOR', 0],
};
// HU-39 y HU-40 en la demostración: mismas acciones de bitácora y mismo bloqueo que la API.
const NOMBRES = {
  'ana.contabilidad': 'Ana Contabilidad',
  elaborador: 'Elaborador de planillas',
  'empresa.dos': 'Elaborador de Bahía Azul',
  operador: 'Operador de planillas',
};
export const ACCIONES_BITACORA = [
  'Inicio de sesión',
  'Inicio de sesión fallido',
  'Cuenta bloqueada',
  'Intento con cuenta bloqueada',
  'Carga de planilla',
  'Envío al operador',
  'Autorización interna',
  'Devolución',
  'Descarga del archivo original',
];
const ACCION_REVISION = {
  'enviar-operador': 'Envío al operador',
  'autorizar-operador': 'Autorización interna',
  'devolver-operador': 'Devolución',
};
function anotar(estado, { empresaRuc, usuario, rol, accion, serieId = null, intentoId = null, detalle = '' }) {
  estado.bitacora ??= [];
  estado.bitacora.push({
    id: crypto.randomUUID(),
    fecha: new Date().toISOString(),
    empresaRuc,
    usuario,
    rol,
    accion,
    serieId,
    intentoId,
    detalle,
  });
}
let memoria = { version: 3, series: {}, sesiones: {} };
const copiar = (v) => structuredClone(v);
const error = (estado, mensaje) => Object.assign(new Error(mensaje), { estado });
// El archivo original se guarda en IndexedDB: localStorage no admite binarios grandes.
const BD_ARCHIVOS = 'portal-planillas-archivos';
const ALMACEN_ARCHIVOS = 'archivos';
function abrirBdArchivos() {
  return new Promise((resolve, reject) => {
    const solicitud = indexedDB.open(BD_ARCHIVOS, 1);
    solicitud.onupgradeneeded = () => solicitud.result.createObjectStore(ALMACEN_ARCHIVOS);
    solicitud.onsuccess = () => resolve(solicitud.result);
    solicitud.onerror = () => reject(solicitud.error);
  });
}
async function conservarArchivoDemo(intentoId, archivo) {
  if (typeof indexedDB === 'undefined') return;
  const bd = await abrirBdArchivos();
  try {
    await new Promise((resolve, reject) => {
      const transaccion = bd.transaction(ALMACEN_ARCHIVOS, 'readwrite');
      transaccion
        .objectStore(ALMACEN_ARCHIVOS)
        .put({ nombre: archivo.name, tipo: archivo.type, contenido: archivo }, intentoId);
      transaccion.oncomplete = () => resolve();
      transaccion.onerror = () => reject(transaccion.error);
    });
  } finally {
    bd.close();
  }
}
async function leerArchivoDemo(intentoId) {
  if (typeof indexedDB === 'undefined') return null;
  const bd = await abrirBdArchivos();
  try {
    return await new Promise((resolve, reject) => {
      const solicitud = bd.transaction(ALMACEN_ARCHIVOS, 'readonly').objectStore(ALMACEN_ARCHIVOS).get(intentoId);
      solicitud.onsuccess = () => resolve(solicitud.result ?? null);
      solicitud.onerror = () => reject(solicitud.error);
    });
  } finally {
    bd.close();
  }
}
function estadoActual() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    if (s?.version === 3 && s.series && s.sesiones) return s;
  } catch {
    /* La memoria conserva el estado mientras la pestaña permanezca abierta. */
  }
  return copiar(memoria);
}
function guardar(estado) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(estado));
  } catch {
    throw error(
      507,
      'No se pudo guardar la demostración. Libera espacio o permite el almacenamiento local del navegador.',
    );
  }
  memoria = copiar(estado);
}
function identidad(estado, sesion) {
  const u = estado.sesiones[sesion?.token];
  if (!u || !['ELABORADOR', 'OPERADOR'].includes(u.rol) || u.expira < Date.now()) {
    window.dispatchEvent(new Event('sesion-expirada'));
    throw error(401, 'Tu sesión expiró. Vuelve a iniciar sesión.');
  }
  return u;
}
const puedeLeer = (s, u) => u.empresas.some((e) => e.ruc === s.empresaRuc);
function buscar(estado, id, u) {
  const s = estado.series[id];
  if (!s || !puedeLeer(s, u)) throw error(404, 'No encontramos esa planilla.');
  return s;
}
function resumen(s) {
  const { intentos, eventos, comprobante, ...resto } = s;
  const ultimo = intentos.find((i) => i.id === s.ultimoIntentoId);
  return {
    ...resto,
    estado: estadoIntento(ultimo),
    revisionInterna: revisionDeIntento(s),
    numeroIntentos: intentos.length,
    ultimoIntentoResumen: ultimo
      ? Object.fromEntries(
          [
            'id',
            'numero',
            'archivo',
            'usuario',
            'validadaEn',
            'filas',
            'filasConError',
            'totalSalarios',
            'valida',
            'estructuraValida',
            'salariosValidos',
            'totalSalariosParcial',
          ].map((k) => [k, ultimo[k]]),
        )
      : null,
  };
}
const publico = (s) => copiar({ ...resumen(s), intentos: s.intentos, revisionesInternas: revisionesPublicas(s) });
export const mockApi = {
  async ingresar({ ruc, usuario, clave }) {
    const nombre = String(usuario ?? '').trim();
    const cuenta = Object.hasOwn(CUENTAS, nombre) ? CUENTAS[nombre] : null;
    const estado = estadoActual();
    if (!cuenta)
      throw error(401, 'La cuenta o la contraseña no son válidas. Revisa el RUC, el usuario y la contraseña.');
    const propia = EMPRESAS[cuenta[1]];
    const nota = (accion, detalle) =>
      anotar(estado, { empresaRuc: propia.ruc, usuario: nombre, rol: cuenta[0], accion, detalle });
    estado.fallos ??= {};
    const f = estado.fallos[nombre] ?? { intentos: 0, hasta: 0 };
    const bloqueada = () =>
      Object.assign(
        error(
          423,
          'La cuenta está bloqueada por 15 minutos por intentos fallidos. Intenta más tarde o pide que la desbloqueen.',
        ),
        {
          codigo: 'cuenta_bloqueada',
        },
      );
    if (f.hasta > Date.now()) {
      nota('Intento con cuenta bloqueada');
      guardar(estado);
      throw bloqueada();
    }
    if (clave !== 'demo1234') {
      f.intentos += 1;
      nota('Inicio de sesión fallido', 'Contraseña incorrecta');
      if (f.intentos >= 3) {
        f.intentos = 0;
        f.hasta = Date.now() + 15 * 60000;
        nota('Cuenta bloqueada', 'Bloqueada 15 minutos por 3 intentos fallidos');
      }
      estado.fallos[nombre] = f;
      guardar(estado);
      if (f.hasta > Date.now()) throw bloqueada();
      throw error(401, 'La cuenta o la contraseña no son válidas. Revisa el RUC, el usuario y la contraseña.');
    }
    const empresas = [propia];
    const empresa = empresas.find((e) => e.ruc === String(ruc ?? '').trim());
    if (!empresa) throw error(403, 'Esta cuenta no está asignada a esa empresa. Confirma el RUC con tu administrador.');
    delete estado.fallos[nombre];
    nota('Inicio de sesión');
    const sesion = {
      token: `demo.${crypto.randomUUID()}`,
      usuario: nombre,
      nombre: NOMBRES[nombre],
      rol: cuenta[0],
      roles: [cuenta[0]],
      empresa,
      empresas,
    };
    estado.sesiones[sesion.token] = { ...sesion, expira: Date.now() + 3600000 };
    for (const [token, s] of Object.entries(estado.sesiones)) if (s.expira < Date.now()) delete estado.sesiones[token];
    guardar(estado);
    return copiar(sesion);
  },
  async validar({ archivo, referencia, periodo, tipo, serieId, clave }, sesion) {
    let estado = estadoActual();
    let u = identidad(estado, sesion);
    if (u.rol !== 'ELABORADOR') throw error(403, 'Solo el elaborador puede cargar un archivo.');
    if (clave) {
      const registro = (estado.claves ?? {})[`${u.empresa.ruc}|${clave}`];
      const previo = registro && estado.series[registro.serieId]?.intentos.find((i) => i.id === registro.intentoId);
      if (previo) return copiar({ ...previo, estado: estadoIntento(previo) });
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo ?? '') || !['Regular', 'Complementaria', 'Corrección'].includes(tipo))
      throw error(400, 'Selecciona un período y un tipo válidos.');
    if (!archivo) throw error(400, 'Selecciona el archivo de la planilla.');
    const resultado = validarPlanilla(await leerArchivo(archivo), undefined, { periodo });
    const contraste = contrastarPlanilla(
      resultado,
      referencia ? validarPlanilla(await leerArchivo(referencia), undefined, { periodo }) : undefined,
      referencia?.name,
    );
    estado = estadoActual();
    u = identidad(estado, sesion);
    const fecha = new Date().toISOString();
    let s;
    if (serieId) {
      s = buscar(estado, serieId, u);
      if (s.empresaRuc !== u.empresa.ruc || s.periodo !== periodo || s.tipo !== tipo)
        throw error(409, 'La corrección debe conservar empresa, período y tipo.');
    } else
      s = {
        id: crypto.randomUUID(),
        empresaRuc: u.empresa.ruc,
        empresaNombre: u.empresa.nombre,
        periodo,
        tipo,
        estado: estadoIntento({ ...resultado, contraste, valida: resultado.errores.length === 0 }),
        ultimoIntentoId: null,
        creadaEn: fecha,
        actualizadaEn: fecha,
        intentos: [],
        eventos: [],
      };
    const intento = {
      ...resultado,
      contraste,
      id: crypto.randomUUID(),
      serieId: s.id,
      numero: s.intentos.length + 1,
      empresaRuc: s.empresaRuc,
      empresaNombre: s.empresaNombre,
      archivo: archivo.name,
      periodo,
      tipo,
      usuario: u.usuario,
      validadaEn: fecha,
      valida: resultado.errores.length === 0,
    };
    s.intentos.push(copiar(intento));
    s.ultimoIntentoId = intento.id;
    s.actualizadaEn = fecha;
    s.estado = estadoIntento(intento);
    delete s.comprobante;
    s.eventos.push({
      id: crypto.randomUUID(),
      accion: 'carga',
      decision: null,
      motivo: '',
      usuario: u.usuario,
      rol: u.rol,
      intentoId: intento.id,
      fecha,
    });
    if (clave) {
      estado.claves ??= {};
      estado.claves[`${u.empresa.ruc}|${clave}`] = { serieId: s.id, intentoId: intento.id };
    }
    estado.series[s.id] = s;
    const errores = resultado.errores.length;
    anotar(estado, {
      empresaRuc: u.empresa.ruc,
      usuario: u.usuario,
      rol: u.rol,
      accion: 'Carga de planilla',
      serieId: s.id,
      intentoId: intento.id,
      detalle: `${archivo.name} | período ${periodo} | ${tipo} | ${errores ? `${errores} error(es)` : 'sin errores'}`,
    });
    guardar(estado);
    try {
      await conservarArchivoDemo(intento.id, archivo);
    } catch {
      /* La planilla queda disponible aunque el navegador no permita conservar el archivo. */
    }
    return copiar({ ...intento, estado: estadoIntento(intento) });
  },
  async series(sesion) {
    const estado = estadoActual(),
      u = identidad(estado, sesion);
    return copiar(
      Object.values(estado.series)
        .filter((s) => puedeLeer(s, u))
        .map(resumen)
        .sort((a, b) => b.actualizadaEn.localeCompare(a.actualizadaEn)),
    );
  },
  async revisionInterna({ serieId, intentoId, decision, motivo = '', idempotencyKey }, sesion) {
    const estado = estadoActual(),
      u = identidad(estado, sesion),
      original = buscar(estado, serieId, u);
    const accion =
      decision === 'enviar'
        ? 'enviar-operador'
        : decision === 'autorizar'
          ? 'autorizar-operador'
          : decision === 'devolver'
            ? 'devolver-operador'
            : '';
    const id = crypto.randomUUID();
    const serie = aplicarRevisionOperador(original, {
      intentoId,
      accion,
      motivo,
      usuario: u.usuario,
      rol: u.rol,
      clave: idempotencyKey,
      id,
      fecha: new Date().toISOString(),
    });
    estado.series[serie.id] = serie;
    if (serie.eventos.some((e) => e.id === id))
      anotar(estado, {
        empresaRuc: u.empresa.ruc,
        usuario: u.usuario,
        rol: u.rol,
        accion: ACCION_REVISION[accion],
        serieId: serie.id,
        intentoId,
        detalle: accion === 'devolver-operador' ? `Motivo: ${String(motivo).trim()}` : `Período ${serie.periodo}`,
      });
    guardar(estado);
    return publico(serie);
  },
  async detalleSerie(id, sesion) {
    const estado = estadoActual();
    return publico(buscar(estado, id, identidad(estado, sesion)));
  },
  async archivoOriginal(serieId, intentoId, sesion) {
    const estado = estadoActual();
    const u = identidad(estado, sesion);
    const s = buscar(estado, serieId, u);
    if (!s.intentos.some((i) => i.id === intentoId)) throw error(404, 'No encontramos ese intento en esta planilla.');
    let guardado;
    try {
      guardado = await leerArchivoDemo(intentoId);
    } catch {
      guardado = null;
    }
    if (!guardado)
      throw error(
        404,
        'El archivo original no está disponible para esta planilla. Vuelve a cargarla para conservarlo.',
      );
    anotar(estado, {
      empresaRuc: u.empresa.ruc,
      usuario: u.usuario,
      rol: u.rol,
      accion: 'Descarga del archivo original',
      serieId,
      intentoId,
      detalle: guardado.nombre,
    });
    guardar(estado);
    return { blob: guardado.contenido, nombre: guardado.nombre };
  },
  async bitacora({ serieId = '', accion = '' } = {}, sesion) {
    const estado = estadoActual();
    const u = identidad(estado, sesion);
    if (u.rol !== 'OPERADOR') throw error(403, 'Solo el operador consulta la bitácora.');
    const entradas = [...(estado.bitacora ?? [])]
      .reverse()
      .filter((e) => u.empresas.some((x) => x.ruc === e.empresaRuc))
      .filter((e) => !serieId || e.serieId === serieId)
      .filter((e) => !accion || e.accion === accion)
      .slice(0, 200)
      .map(({ empresaRuc, ...e }) => e);
    return copiar({ acciones: ACCIONES_BITACORA, entradas });
  },
  async periodoAnterior(id, sesion) {
    const estado = estadoActual();
    const s = buscar(estado, id, identidad(estado, sesion));
    return copiar(compararConPeriodoAnterior(s, serieAnteriorMasReciente(Object.values(estado.series), s)));
  },
  async comparar(id, anterior, actual, sesion) {
    const estado = estadoActual();
    const s = buscar(estado, id, identidad(estado, sesion));
    const antes = s.intentos.find((i) => i.id === anterior);
    const despues = s.intentos.find((i) => i.id === actual);
    if (!antes || !despues) throw error(404, 'No encontramos esos intentos en esta planilla.');
    if (antes.numero >= despues.numero) throw error(400, 'Selecciona un intento anterior y uno posterior.');
    return compararIntentos(antes, despues);
  },
  async cargas(sesion) {
    const estado = estadoActual();
    const u = identidad(estado, sesion);
    return copiar(
      Object.values(estado.series)
        .filter((s) => puedeLeer(s, u))
        .flatMap((s) =>
          s.eventos
            .filter((e) => e.accion === 'carga')
            .map((e) => ({
              id: e.id,
              fecha: e.fecha,
              periodo: s.periodo,
              archivo: s.intentos.find((i) => i.id === e.intentoId)?.archivo,
              usuario: e.usuario,
              tipo: 'Pre-validación',
              resultado: e.accion,
              serieId: s.id,
            })),
        )
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    );
  },
  async reglas(sesion) {
    const estado = estadoActual();
    identidad(estado, sesion);
    // La demostración local no aplica REGLAS_DESACTIVADAS; todas las reglas están activas.
    return COLUMNAS_OBLIGATORIAS.map((id) => ({ id, campo: NOMBRES_CAMPO[id], activa: true }));
  },
};
