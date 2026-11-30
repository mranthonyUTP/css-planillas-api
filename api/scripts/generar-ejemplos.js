import ExcelJS from 'exceljs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { COLUMNAS_SIPE, NOMBRES_SIPE, RUBROS } from '../../shared/planillas.js';

const destino = new URL('../../web/public/ejemplos/', import.meta.url);
await mkdir(destino, { recursive: true });

const TOTAL = 200;
// Los cinco primeros conservan las identidades y la observación del recorrido guiado.
const BASE = [
  { nombre: 'María', apellido: 'Pérez', sueldo: '1200.00', horasExtras: '30.00' },
  { nombre: 'Luis', apellido: 'Gómez', sueldo: '1100.00', horasExtras: '0.00' },
  { nombre: 'Ana', apellido: 'Ríos', sueldo: '980.50', horasExtras: '0.00' },
  { nombre: 'Carlos', apellido: 'Díaz', sueldo: '1350.00', horasExtras: '20.00' },
  { nombre: 'Elena', apellido: 'Ruiz', sueldo: '1050.00', horasExtras: '0.00' },
];
const NOMBRES = ['José', 'Carmen', 'Juan', 'Rosa', 'Pedro', 'Marta', 'Jorge', 'Lucía', 'Miguel', 'Sofía', 'Raúl', 'Elena', 'Diego', 'Claudia', 'Andrés', 'Valeria', 'Felipe', 'Gabriela', 'Ramón', 'Isabel'];
const APELLIDOS = ['García', 'Rodríguez', 'Martínez', 'López', 'González', 'Hernández', 'Torres', 'Castillo', 'Vargas', 'Mendoza'];
const RANGOS = {
  horas_extras: [1000, 25000],
  impuesto_sobre_renta: [2000, 30000],
  decimo_tercer_mes: [5000, 20000],
  vacaciones: [2000, 15000],
  comisiones: [1000, 30000],
  bonificaciones: [1000, 10000],
  combustible: [2000, 10000],
  dieta: [1000, 5000],
  salario_en_especie: [1000, 8000],
  viaticos: [1000, 10000],
  gasto_de_representacion: [2000, 15000],
  impuesto_sobre_renta_gasto_representacion: [500, 3000],
  decimo_tercer_mes_gasto_representacion: [500, 3000],
  primas_de_produccion: [1000, 20000],
  dividendo: [5000, 50000],
  participacion_beneficio_ingresos: [5000, 50000],
  gratificacion_aguinaldo: [2000, 20000],
  preaviso: [5000, 30000],
  indemnizacion: [10000, 80000],
};

const importe = (centimos) => (centimos / 100).toFixed(2);
const valorRubro = (id, i) => {
  const j = RUBROS.findIndex((r) => r.id === id);
  if ((i + j) % 6 !== 0) return '0.00';
  const [min, max] = RANGOS[id];
  return importe(min + ((i * 37 + j * 7919) % (max - min + 1)));
};

const persona = (i) => {
  const fija = BASE[i];
  const fila = {
    tipo_documento: 'Cédula',
    numero_documento: `8-000-${1001 + i}`,
    numero_seguro_social: String(i + 1).padStart(6, '0'),
    nombre: fija?.nombre ?? NOMBRES[(i - 5) % NOMBRES.length],
    apellido: fija?.apellido ?? APELLIDOS[Math.floor((i - 5) / NOMBRES.length) % APELLIDOS.length],
    sueldo: fija?.sueldo ?? importe(85000 + ((i * 12347) % 125000)),
  };
  for (const { id } of RUBROS) {
    if (id === 'sueldo') continue;
    fila[id] = fija ? (id === 'horas_extras' ? fija.horasExtras : '0.00') : valorRubro(id, i);
  }
  return fila;
};

const referencia = Array.from({ length: TOTAL }, (_, i) => persona(i));
const conAna = (valor) => referencia.map((fila, i) => i === 2 ? { ...fila, horas_extras: valor } : fila);
const extra = {
  ...persona(TOTAL),
  nombre: 'Carlos', apellido: 'Ruiz',
  numero_documento: '8-000-9001', numero_seguro_social: '000900', sueldo: '1350.00',
};
const planilla = [{ ...referencia[0], sueldo: '1250.00' }, referencia[1], extra, ...referencia.slice(3)];

const conEncabezados = COLUMNAS_SIPE.map((c) => NOMBRES_SIPE[c]);
const archivos = [
  ['sipe_referencia_correcta.xlsx', conEncabezados, referencia, 'Planilla', true],
  ['sipe_referencia_con_observaciones.xlsx', conEncabezados, conAna('cien'), 'Planilla', true],
  ['sipe_referencia_corregida.xlsx', conEncabezados, conAna('100.00'), 'Planilla', true],
  ['plantilla_referencia_25_columnas.xlsx', conEncabezados, [], 'Planilla', true],
  ['planilla_con_diferencias_ejemplo.xlsx', COLUMNAS_SIPE, planilla, 'Datos sintéticos', false],
  ['nomina_referencia_ejemplo.xlsx', COLUMNAS_SIPE, referencia, 'Datos sintéticos', false],
  ['planilla_corregida_ejemplo.xlsx', COLUMNAS_SIPE, referencia, 'Datos sintéticos', false],
];

for (const [archivo, encabezados, filas, hoja, conNotas] of archivos) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Portal de Planillas';
  const sheet = libro.addWorksheet(hoja);
  sheet.addRow(encabezados);
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2E59' } };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const fila of filas) sheet.addRow(COLUMNAS_SIPE.map((c) => fila[c]));
  sheet.columns.forEach((columna, i) => {
    columna.width = i < 5 ? 24 : Math.min(45, Math.max(encabezados[i].length, NOMBRES_SIPE[COLUMNAS_SIPE[i]].length) + 4);
  });
  if (conNotas) {
    const notas = libro.addWorksheet('Referencia');
    notas.addRow(['Datos ficticios para recorrer la prevalidación del portal.']);
    notas.addRow(['Estructura de referencia de 25 columnas basada en el manual aportado; no acredita compatibilidad vigente con SIPE.']);
    if (filas.length) notas.addRow([`Ejemplo largo: ${filas.length} empleados sintéticos; los 20 rubros aparecen al menos una vez.`]);
    notas.columns = [{ width: 120 }];
  }
  await libro.xlsx.writeFile(fileURLToPath(new URL(archivo, destino)));
  console.log(`${archivo}: ${filas.length} filas`);
}
