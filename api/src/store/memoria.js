import { crearSerie, agregarIntento, resumirSerie, cargaDeEvento, intentoConEstado } from './dominio.js';
import { conflicto, noEncontrado } from '../errores.js';
import { aplicarRevisionOperador } from '../../../shared/revision-operador.js';
import { serieAnteriorMasReciente } from '../../../shared/periodo-anterior.js';
import { config } from '../config.js';
import { usuariosIniciales, aplicarFallo, cuentaPublica } from '../usuarios.js';

export function crearStoreMemoria({ claveInicial = config.demoClave } = {}) {
  const series = new Map();
  // Usuarios y bitácora: mismas operaciones que las tablas usuarios y bitacora de PostgreSQL.
  const usuarios = new Map(usuariosIniciales(claveInicial).map((u) => [u.usuario, u]));
  const bitacora = [];
  const claves = new Map();
  const archivos = new Map();
  const claveDe = (empresaRuc, clave) => `${empresaRuc}\u0000${clave}`;
  const permitida = (s, rucs) => s && rucs.includes(s.empresaRuc);
  const obtener = (id, rucs) => {
    const s = series.get(id);
    if (!permitida(s, rucs)) throw noEncontrado('No encontramos esa planilla.');
    return s;
  };
  return {
    tipo: 'memoria',
    async buscarIntentoPorClave({ empresaRuc, clave }) {
      const registro = claves.get(claveDe(empresaRuc, clave));
      const serie = registro && series.get(registro.serieId);
      if (!serie || serie.empresaRuc !== empresaRuc) return null;
      const intento = intentoConEstado(serie, registro.intentoId);
      return intento ? { intento, huella: registro.huella } : null;
    },
    async guardarIntento({ serieId, intento, clave, huella }) {
      if (clave) {
        const registro = claves.get(claveDe(intento.empresaRuc, clave));
        const previa = registro && series.get(registro.serieId);
        if (previa && previa.empresaRuc === intento.empresaRuc) {
          if (registro.huella !== huella)
            throw conflicto(
              'La clave de idempotencia ya se usó con otro contenido. Usa una clave nueva.',
              'clave_reutilizada',
            );
          return intentoConEstado(previa, registro.intentoId);
        }
      }
      const original = serieId ? obtener(serieId, [intento.empresaRuc]) : crearSerie(intento);
      const s = agregarIntento(original, intento);
      series.set(s.id, s);
      if (clave) claves.set(claveDe(s.empresaRuc, clave), { serieId: s.id, intentoId: s.intentos.at(-1).id, huella });
      return { ...structuredClone(s.intentos.at(-1)), estado: s.estado };
    },
    async listarPlanillas(rucs) {
      return [...series.values()]
        .filter((s) => permitida(s, rucs))
        .map((s) => resumirSerie(s))
        .sort((a, b) => b.actualizadaEn.localeCompare(a.actualizadaEn));
    },
    async revisarOperador(entrada) {
      const serie = aplicarRevisionOperador(obtener(entrada.idSerie, entrada.rucs), entrada);
      series.set(serie.id, serie);
      return structuredClone(serie);
    },
    async obtenerPlanilla(id, rucs) {
      const s = series.get(id);
      return permitida(s, rucs) ? structuredClone(s) : null;
    },
    async guardarArchivo({ intentoId, empresaRuc, nombre, tipo, contenido }) {
      archivos.set(intentoId, { empresaRuc, nombre, tipo, contenido: Buffer.from(contenido) });
    },
    async obtenerArchivo({ intentoId, empresaRuc }) {
      const archivo = archivos.get(intentoId);
      return archivo && archivo.empresaRuc === empresaRuc ? archivo : null;
    },
    async obtenerSerieAnterior(actual) {
      const anterior = serieAnteriorMasReciente([...series.values()], actual);
      return anterior ? structuredClone(anterior) : null;
    },
    async listarCargas(rucs) {
      return [...series.values()]
        .filter((s) => permitida(s, rucs))
        .flatMap((s) => s.eventos.filter((e) => e.accion === 'carga').map((e) => cargaDeEvento(s, e)))
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
        .slice(0, 500)
        .map(({ empresaRuc, ...c }) => c);
    },
    async buscarUsuario(usuario) {
      const cuenta = usuarios.get(usuario);
      return cuenta ? { ...cuenta } : null;
    },
    async registrarFallo(usuario) {
      const cuenta = aplicarFallo(usuarios.get(usuario));
      usuarios.set(usuario, cuenta);
      return { ...cuenta };
    },
    async registrarIngreso(usuario) {
      usuarios.set(usuario, { ...usuarios.get(usuario), intentosFallidos: 0, bloqueadoHasta: null });
    },
    async crearUsuario(cuenta) {
      if (usuarios.has(cuenta.usuario)) throw conflicto('Ese usuario ya existe.', 'usuario_existente');
      usuarios.set(cuenta.usuario, { activo: true, intentosFallidos: 0, bloqueadoHasta: null, ...cuenta });
    },
    async desbloquearUsuario(usuario) {
      if (!usuarios.has(usuario)) return false;
      usuarios.set(usuario, { ...usuarios.get(usuario), intentosFallidos: 0, bloqueadoHasta: null });
      return true;
    },
    async listarUsuarios() {
      return [...usuarios.values()].map(cuentaPublica).sort((a, b) => a.usuario.localeCompare(b.usuario));
    },
    async registrarBitacora(entrada) {
      bitacora.push(Object.freeze({ ...entrada }));
    },
    async listarBitacora({ rucs, serieId, accion, limite = 200 }) {
      // Se recorre de la última a la primera para que, a igual fecha, salga primero la más reciente.
      return [...bitacora]
        .reverse()
        .filter((e) => rucs.includes(e.empresaRuc))
        .filter((e) => !serieId || e.serieId === serieId)
        .filter((e) => !accion || e.accion === accion)
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
        .slice(0, limite)
        .map((e) => ({ ...e }));
    },
    async cerrar() {},
  };
}
