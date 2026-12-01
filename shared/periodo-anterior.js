import { compararIntentos } from './planillas.js';

const ultimoIntento = (serie) => {
  if (!serie?.intentos?.length) return null;
  return serie.intentos.find((i) => i.id === serie.ultimoIntentoId) ?? serie.intentos.at(-1);
};

export function serieAnteriorMasReciente(series, actual) {
  const anteriores = (series ?? []).filter(
    (s) =>
      s &&
      s.id !== actual.id &&
      s.empresaRuc === actual.empresaRuc &&
      s.tipo === actual.tipo &&
      s.periodo < actual.periodo,
  );
  anteriores.sort(
    (a, b) =>
      b.periodo.localeCompare(a.periodo) ||
      String(b.actualizadaEn ?? '').localeCompare(String(a.actualizadaEn ?? '')) ||
      String(a.id).localeCompare(String(b.id)),
  );
  return anteriores[0] ?? null;
}

export function compararConPeriodoAnterior(actual, anterior) {
  const intentoActual = ultimoIntento(actual);
  const base = {
    disponible: false,
    empresaRuc: actual.empresaRuc,
    periodoActual: actual.periodo,
    tipo: actual.tipo,
  };
  if (!intentoActual)
    return {
      ...base,
      motivo: 'La planilla actual no conserva un intento para comparar.',
    };
  if (!anterior)
    return {
      ...base,
      motivo: 'Todavía no hay una planilla del período anterior para esta empresa y tipo.',
    };
  const intentoAnterior = ultimoIntento(anterior);
  if (!intentoAnterior)
    return {
      ...base,
      motivo: 'La planilla del período anterior no conserva un intento para comparar.',
    };
  return {
    ...compararIntentos(intentoAnterior, intentoActual),
    disponible: true,
    referencia: {
      serieId: anterior.id,
      intentoId: intentoAnterior.id,
      numero: intentoAnterior.numero,
      periodo: anterior.periodo,
      tipo: anterior.tipo,
      archivo: intentoAnterior.archivo,
      validadaEn: intentoAnterior.validadaEn,
    },
    actual: {
      serieId: actual.id,
      intentoId: intentoActual.id,
      numero: intentoActual.numero,
      periodo: actual.periodo,
      tipo: actual.tipo,
      archivo: intentoActual.archivo,
      validadaEn: intentoActual.validadaEn,
    },
    comprobado: [
      'Presencia de trabajadores por tipo y número de documento',
      'Sueldo y rubros de las 25 columnas SIPE',
      'Días laborados y código de ocupación',
    ],
    noVerificado: [
      'Identidad oficial ante la CSS',
      'Cambios de nómina ocurridos fuera de la planilla',
      'Cuotas y pagos efectivamente realizados',
    ],
  };
}
