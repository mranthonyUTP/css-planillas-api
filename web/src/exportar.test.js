import test from 'node:test';
import assert from 'node:assert/strict';
import { COLUMNAS_SIPE, NOMBRES_SIPE } from '../../shared/planillas.js';
import { construirCsvSipe, filaSipe, nombreArchivoSipe } from './exportar.js';

const base = {
  fila: 2,
  tipoDocumento: 'Cédula',
  documento: '8-1026-1938',
  seguroSocial: '123456',
  nombre: 'Ana "La" Jefa',
  apellido: 'Pérez, Gómez',
  rubros: { sueldo: '1000.00', horas_extras: '25.50' },
  valido: true,
  errores: [],
};

test('la fila SIPE respeta el orden y las 25 columnas', () => {
  const fila = filaSipe(base);
  assert.equal(fila.length, COLUMNAS_SIPE.length);
  assert.equal(fila.length, 25);
  assert.deepEqual(fila.slice(0, 5), ['Cédula', '8-1026-1938', '123456', 'Ana "La" Jefa', 'Pérez, Gómez']);
  assert.equal(fila[5], '1000.00');
  assert.equal(fila[6], '25.50');
  assert.equal(fila[24], '');
});

test('el CSV incluye encabezados SIPE y escapa comas y comillas', () => {
  const lineas = construirCsvSipe([base]).split('\r\n');
  assert.equal(lineas.length, 2);
  assert.equal(lineas[0].split('","').length, 25);
  assert.match(lineas[0], /"Tipo de documento"/);
  assert.match(lineas[0], /"Indemnización"/);
  assert.match(lineas[1], /"Ana ""La"" Jefa"/);
  assert.match(lineas[1], /"Pérez, Gómez"/);
});

test('por defecto solo exporta registros sin observaciones', () => {
  const conError = { ...base, fila: 3, valido: false, errores: [{ fila: 3 }] };
  assert.equal(construirCsvSipe([base, conError]).split('\r\n').length, 2);
  assert.equal(construirCsvSipe([base, conError], { soloValidos: false }).split('\r\n').length, 3);
});

test('un trabajador sin rubros deja las columnas vacías', () => {
  const fila = filaSipe({ ...base, rubros: undefined });
  assert.equal(fila.length, 25);
  assert.deepEqual(fila.slice(5), Array(20).fill(''));
});

test('el nombre del archivo identifica período e intento', () => {
  assert.equal(nombreArchivoSipe({ periodo: '2026-02', numero: 4 }), 'planilla_depurada_sipe_2026-02_intento_4.csv');
});

test('los nombres de encabezado son los del formato SIPE', () => {
  assert.equal(NOMBRES_SIPE.tipo_documento, 'Tipo de documento');
  assert.equal(NOMBRES_SIPE.sueldo, 'Sueldo');
});
