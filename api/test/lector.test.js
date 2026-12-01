import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { leerCsv, leerXlsx } from '../src/validacion/lector.js';

const encabezado = 'cedula,nombre,salario,dias_laborados,codigo_ocupacion\n';

// ZIP sintético: solo cabecera local, directorio central y EOCD, sin datos comprimidos.
function zipDeclarado(tamanos, { zip64 = false } = {}) {
  const directorio = Buffer.alloc(4 + tamanos.length * 46);
  directorio.writeUInt32LE(0x04034b50, 0);
  tamanos.forEach((tam, i) => {
    const pos = 4 + i * 46;
    directorio.writeUInt32LE(0x02014b50, pos);
    directorio.writeUInt32LE(tam, pos + 24);
  });
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(zip64 ? 0xffff : tamanos.length, 10);
  eocd.writeUInt32LE(tamanos.length * 46, 12);
  eocd.writeUInt32LE(4, 16);
  return Buffer.concat([directorio, eocd]);
}

test('rechaza un XLSX cuyo ZIP declara más de 50 MB descomprimidos', async () => {
  await assert.rejects(() => leerXlsx(zipDeclarado([51 * 1024 * 1024])), /límite de 50 MB descomprimido/);
});

test('rechaza un ZIP64 antes de expandirlo', async () => {
  await assert.rejects(() => leerXlsx(zipDeclarado([1024], { zip64: true })), /límite de 50 MB descomprimido/);
});

test('rechaza rápido un .xlsx que no es un ZIP', async () => {
  await assert.rejects(() => leerXlsx(Buffer.from('contenido plano')), /No pudimos leer el archivo Excel/);
});

test('lee un XLSX real con encabezados y registros', async () => {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Planilla');
  hoja.addRow(['cedula', 'nombre', 'salario', 'dias_laborados', 'codigo_ocupacion']);
  hoja.addRow(['8-1', 'María Peña', 1000, 30, 2411]);
  const { encabezados, registros } = await leerXlsx(Buffer.from(await libro.xlsx.writeBuffer()));
  assert.deepEqual(encabezados, ['cedula', 'nombre', 'salario', 'dias_laborados', 'codigo_ocupacion']);
  assert.equal(registros[0].nombre, 'María Peña');
  assert.equal(registros[0].__fila, 2);
});

test('conserva tildes y eñes en un CSV UTF-8', () => {
  const { registros } = leerCsv(Buffer.from(`${encabezado}8-1,María Peña,1000,30,2411\n`, 'utf8'));
  assert.equal(registros[0].nombre, 'María Peña');
});

test('reintenta en Latin-1 cuando el CSV viene de Excel en Windows', () => {
  const fila = Buffer.concat([
    Buffer.from('8-1,Mar'),
    Buffer.from([0xed, 0x61]),
    Buffer.from(' Pe'),
    Buffer.from([0xf1, 0x61]),
    Buffer.from(',1000,30,2411\n'),
  ]);
  const { registros } = leerCsv(Buffer.concat([Buffer.from(encabezado), fila]));
  assert.equal(registros[0].nombre, 'María Peña');
});
