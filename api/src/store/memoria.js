import { crearSerie, agregarIntento, resumirSerie, cargaDeEvento, intentoConEstado } from './dominio.js';
import { conflicto, noEncontrado } from '../errores.js';
import { aplicarRevisionOperador } from '../../../shared/revision-operador.js';
import { serieAnteriorMasReciente } from '../../../shared/periodo-anterior.js';

export function crearStoreMemoria() {
  const series = new Map();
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
    async cerrar() {},
  };
}
