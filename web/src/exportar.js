import { COLUMNAS_SIPE, NOMBRES_SIPE } from '../../shared/planillas.js';
import { escaparCsv } from './formato.js';

function valorSipe(trabajador, columna) {
  if (columna === 'tipo_documento') return trabajador.tipoDocumento ?? '';
  if (columna === 'numero_documento') return trabajador.documento ?? '';
  if (columna === 'numero_seguro_social') return trabajador.seguroSocial ?? '';
  if (columna === 'nombre') return trabajador.nombre ?? '';
  if (columna === 'apellido') return trabajador.apellido ?? '';
  return trabajador.rubros?.[columna] ?? '';
}

export function estaLimpio(trabajador) {
  return trabajador.valido !== false && (trabajador.errores ?? []).length === 0;
}

export function filaSipe(trabajador) {
  return COLUMNAS_SIPE.map((columna) => valorSipe(trabajador, columna));
}

export function construirCsvSipe(trabajadores = [], { soloValidos = true } = {}) {
  const incluidos = soloValidos ? trabajadores.filter(estaLimpio) : trabajadores;
  const encabezado = COLUMNAS_SIPE.map((columna) => escaparCsv(NOMBRES_SIPE[columna])).join(',');
  const filas = incluidos.map((trabajador) => filaSipe(trabajador).map(escaparCsv).join(','));
  return [encabezado, ...filas].join('\r\n');
}

export function nombreArchivoSipe(intento) {
  const periodo = String(intento?.periodo ?? 'periodo').replace(/[^\w-]+/g, '_');
  const numero = String(intento?.numero ?? '0').replace(/[^\w-]+/g, '_');
  return `planilla_depurada_sipe_${periodo}_intento_${numero}.csv`;
}
