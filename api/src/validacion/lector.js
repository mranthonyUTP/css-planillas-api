// Lee una planilla .csv (csv-parse) o .xlsx (exceljs) y la devuelve como encabezados + registros.
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { solicitudInvalida } from '../errores.js';
import { normalizarEncabezado as normalizar } from '../../../shared/planillas.js';

export function normalizarEncabezado(h) {
  return normalizar(h);
}

function construir(filas) {
  const noVacias = filas
    .map((valores, indice) => ({ valores, numero: indice + 1 }))
    .filter(({ valores }) => valores.some((v) => String(v ?? '').trim() !== ''));
  if (noVacias.length === 0) return { encabezados: [], registros: [] };
  if (noVacias.length > 10001) throw solicitudInvalida('El archivo supera el límite técnico de 10 000 registros.');
  const encabezados = noVacias[0].valores.map(normalizarEncabezado);
  while (encabezados.at(-1) === '') encabezados.pop();
  if (encabezados.length > 100) throw solicitudInvalida('El archivo contiene demasiadas columnas.');
  const registros = noVacias.slice(1).map(({ valores, numero }) => ({
    ...Object.fromEntries(encabezados.map((h, i) => [h, String(valores[i] ?? '').trim()])),
    __fila: numero,
  }));
  return { encabezados, registros, filaEncabezado: noVacias[0].numero };
}

export function leerCsv(buffer) {
  try {
    const texto = buffer.toString('utf8');
    // Excel en Windows exporta CSV en Latin-1; si el UTF-8 deja caracteres rotos, se reintenta con esa codificación.
    const contenido = texto.includes('\uFFFD') ? buffer.toString('latin1') : texto;
    const filas = parse(contenido, { bom: true, relax_column_count: true });
    return construir(filas);
  } catch {
    throw solicitudInvalida('No pudimos leer el archivo CSV. Revisa que esté separado por comas.');
  }
}

function textoCelda(celda) {
  const v = celda.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('result' in v) return String(v.result ?? '');
    if ('formula' in v || 'sharedFormula' in v) return `=${v.formula ?? v.sharedFormula}`;
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v);
}

// El .xlsx es un ZIP: se revisa su tamaño descomprimido antes de que ExcelJS lo expanda en memoria.
const MAX_DESCOMPRIMIDO_MB = 50;
const FIRMA_ZIP_LOCAL = 0x04034b50;
const FIRMA_EOCD = 0x06054b50;
const FIRMA_ENTRADA_CENTRAL = 0x02014b50;

function tamanoDescomprimido(buffer) {
  if (buffer.length < 22) return null;
  const desde = Math.max(0, buffer.length - 65_557);
  let eocd = -1;
  for (let i = buffer.length - 22; i >= desde; i--) {
    if (buffer.readUInt32LE(i) === FIRMA_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const entradas = buffer.readUInt16LE(eocd + 10);
  const offset = buffer.readUInt32LE(eocd + 16);
  if (entradas === 0xffff || offset === 0xffffffff) return Infinity;
  let pos = offset;
  let total = 0;
  for (let n = 0; n < entradas; n++) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== FIRMA_ENTRADA_CENTRAL) return null;
    total += buffer.readUInt32LE(pos + 24);
    if (total > MAX_DESCOMPRIMIDO_MB * 1024 * 1024) return total;
    pos += 46 + buffer.readUInt16LE(pos + 28) + buffer.readUInt16LE(pos + 30) + buffer.readUInt16LE(pos + 32);
  }
  return total;
}

export async function leerXlsx(buffer) {
  // Un .xlsx es un ZIP: se descarta lo que no empiece con una cabecera local antes de instanciar ExcelJS.
  if (buffer.length < 4 || buffer.readUInt32LE(0) !== FIRMA_ZIP_LOCAL)
    throw solicitudInvalida('No pudimos leer el archivo Excel. Guárdalo como .xlsx e intenta de nuevo.');
  const descomprimido = tamanoDescomprimido(buffer);
  if (descomprimido !== null && descomprimido > MAX_DESCOMPRIMIDO_MB * 1024 * 1024)
    throw solicitudInvalida(`El archivo Excel supera el límite de ${MAX_DESCOMPRIMIDO_MB} MB descomprimido.`);
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(buffer);
  } catch {
    throw solicitudInvalida('No pudimos leer el archivo Excel. Guárdalo como .xlsx e intenta de nuevo.');
  }
  const hoja = libro.worksheets[0];
  if (!hoja) return { encabezados: [], registros: [] };
  if (hoja.rowCount > 10001 || hoja.columnCount > 100)
    throw solicitudInvalida('El archivo supera el límite técnico de filas o columnas.');
  const filas = [];
  const columnas = hoja.columnCount;
  hoja.eachRow({ includeEmpty: true }, (fila) => {
    const valores = [];
    for (let c = 1; c <= columnas; c++) valores.push(textoCelda(fila.getCell(c)));
    filas.push(valores);
  });
  return construir(filas);
}

export async function leerPlanilla(nombre, buffer) {
  const n = nombre.toLowerCase();
  if (n.endsWith('.csv')) return leerCsv(buffer);
  if (n.endsWith('.xlsx')) return leerXlsx(buffer);
  throw solicitudInvalida('Formato no admitido. Usa un archivo .xlsx o .csv.');
}
