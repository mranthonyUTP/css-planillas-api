import { RUBROS } from './planillas.js';

export function cargaCanonica(intento = {}) {
  const filas = (intento.trabajadores ?? []).map((trabajador) => [
    trabajador.fila ?? '',
    trabajador.tipoDocumento ?? '',
    trabajador.documento ?? '',
    trabajador.seguroSocial ?? '',
    trabajador.nombre ?? '',
    trabajador.apellido ?? '',
    ...RUBROS.map(({ id }) => trabajador.rubros?.[id] ?? ''),
  ]);
  return JSON.stringify({
    empresa: intento.empresaRuc ?? '',
    periodo: intento.periodo ?? '',
    tipo: intento.tipo ?? '',
    archivo: intento.archivo ?? '',
    filas,
  });
}

export async function sha256Hex(texto) {
  const bytes = new TextEncoder().encode(String(texto ?? ''));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function huellaIntento(intento) {
  return sha256Hex(cargaCanonica(intento));
}
