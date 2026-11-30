import { leerArchivo } from './archivo.js';
import { COLUMNAS_OBLIGATORIAS, NOMBRES_CAMPO } from './reglas.js';
import { COLUMNAS_SIPE, NOMBRES_SIPE, esFormatoSipe } from '../../../shared/planillas.js';

export const LIMITES_ARCHIVO = { bytes: 5 * 1024 * 1024, registros: 10_000, columnas: 100 };

export async function prechequearArchivo(archivo) {
  if (archivo.size > LIMITES_ARCHIVO.bytes) throw new Error('El archivo supera el máximo de 5 MB.');
  const { encabezados = [], registros = [] } = await leerArchivo(archivo);
  const sipe = esFormatoSipe(encabezados);
  const requeridas = sipe ? COLUMNAS_SIPE : COLUMNAS_OBLIGATORIAS;
  const nombres = sipe ? NOMBRES_SIPE : NOMBRES_CAMPO;
  const presentes = new Set(encabezados);
  return {
    formato: sipe ? 'SIPE · 25 columnas' : 'Demo · 5 columnas',
    filas: registros.length,
    columnas: encabezados.length,
    vacio: encabezados.length === 0 || registros.length === 0,
    excedeColumnas: encabezados.length > LIMITES_ARCHIVO.columnas,
    faltantes: requeridas.filter((id) => !presentes.has(id)).map((id) => ({ id, campo: nombres[id] })),
  };
}
