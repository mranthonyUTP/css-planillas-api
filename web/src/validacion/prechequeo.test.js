import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prechequearArchivo, LIMITES_ARCHIVO } from './prechequeo.js';
import { COLUMNAS_SIPE } from '../../../shared/planillas.js';

const archivo = (contenido, nombre = 'planilla.csv') => new File([contenido], nombre, { type: 'text/csv' });
const csvDemo = 'cedula,nombre,salario,dias_laborados,codigo_ocupacion\n8-123-456,Ana Ríos,1250.00,30,2411\n';

test('reconoce el formato de cinco columnas y cuenta las filas de datos', async () => {
  const chequeo = await prechequearArchivo(archivo(csvDemo));
  assert.equal(chequeo.formato, 'Demo · 5 columnas');
  assert.equal(chequeo.filas, 1);
  assert.equal(chequeo.columnas, 5);
  assert.deepEqual(chequeo.faltantes, []);
  assert.equal(chequeo.vacio, false);
});

test('lista las columnas obligatorias ausentes antes de enviar', async () => {
  const chequeo = await prechequearArchivo(archivo('cedula,nombre\n8-123-456,Ana Ríos\n'));
  assert.deepEqual(
    chequeo.faltantes.map(({ id }) => id),
    ['salario', 'dias_laborados', 'codigo_ocupacion'],
  );
  assert.deepEqual(
    chequeo.faltantes.map(({ campo }) => campo),
    ['Salario devengado', 'Días laborados', 'Código de ocupación'],
  );
});

test('reconoce el formato SIPE de 25 columnas', async () => {
  const contenido = `${COLUMNAS_SIPE.join(',')}\n${COLUMNAS_SIPE.map(() => '1').join(',')}\n`;
  const chequeo = await prechequearArchivo(archivo(contenido));
  assert.equal(chequeo.formato, 'SIPE · 25 columnas');
  assert.equal(chequeo.columnas, 25);
  assert.deepEqual(chequeo.faltantes, []);
});

test('marca un archivo sin trabajadores y otro con demasiadas columnas', async () => {
  const vacio = await prechequearArchivo(archivo('cedula,nombre,salario,dias_laborados,codigo_ocupacion\n'));
  assert.equal(vacio.vacio, true);
  const columnas = [
    'cedula',
    'nombre',
    'salario',
    'dias_laborados',
    'codigo_ocupacion',
    ...Array.from({ length: 96 }, (_, i) => `extra_${i}`),
  ];
  const ancho = await prechequearArchivo(archivo(`${columnas.join(',')}\n${columnas.map(() => '1').join(',')}\n`));
  assert.equal(ancho.columnas, 101);
  assert.equal(ancho.excedeColumnas, true);
});

test('aplica los mismos límites del servidor', async () => {
  await assert.rejects(() => prechequearArchivo(archivo('x'.repeat(LIMITES_ARCHIVO.bytes + 1))), /5 MB/);
  const filas = [
    'cedula,nombre,salario,dias_laborados,codigo_ocupacion',
    ...Array.from({ length: 10_001 }, () => '8-123-456,Ana,1,1,2411'),
  ];
  await assert.rejects(() => prechequearArchivo(archivo(filas.join('\n'))), /10 000 registros/);
});
