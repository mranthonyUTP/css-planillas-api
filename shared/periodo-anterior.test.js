import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirTrabajadores } from './planillas.js';
import { serieAnteriorMasReciente, compararConPeriodoAnterior } from './periodo-anterior.js';

const intento = (id, filas, extra = {}) => ({
  id,
  numero: 1,
  archivo: `${id}.csv`,
  validadaEn: '2026-10-05T10:00:00.000Z',
  filas: filas.length,
  totalSalarios: filas.reduce((total, [, , salario]) => total + Number(salario), 0),
  valida: true,
  trabajadores: construirTrabajadores(
    filas.map(([cedula, nombre, salario]) => ({ cedula, nombre, salario })),
    [],
    'demo-5-columnas',
  ),
  ...extra,
});
const serie = (
  id,
  { empresaRuc = 'empresa-1', tipo = 'Regular', periodo, intentos, actualizadaEn = '2026-10-05T10:00:00.000Z' },
) => ({
  id,
  empresaRuc,
  tipo,
  periodo,
  actualizadaEn,
  intentos,
  ultimoIntentoId: intentos.at(-1)?.id ?? null,
});

const octubre = serie('oct', {
  periodo: '2026-10',
  intentos: [
    intento('oct-1', [
      ['8-000-1001', 'María Pérez', '1200.00'],
      ['8-000-1002', 'Luis Gómez', '1100.00'],
    ]),
  ],
});
const septiembre = serie('sep', {
  periodo: '2026-09',
  intentos: [intento('sep-1', [['8-000-1001', 'María Pérez', '1150.00']])],
});
const noviembre = serie('nov', {
  periodo: '2026-11',
  intentos: [
    intento('nov-1', [
      ['8-000-1001', 'María Pérez', '1250.00'],
      ['8-000-1003', 'Ana Ríos', '980.00'],
    ]),
  ],
});

test('elige el período inmediatamente anterior de la misma empresa y tipo', () => {
  const otraEmpresa = serie('ajena', {
    empresaRuc: 'empresa-2',
    periodo: '2026-10',
    intentos: [intento('ajena-1', [])],
  });
  const complementaria = serie('comp', {
    tipo: 'Complementaria',
    periodo: '2026-10',
    intentos: [intento('comp-1', [])],
  });
  const anterior = serieAnteriorMasReciente([octubre, septiembre, noviembre, otraEmpresa, complementaria], noviembre);
  assert.equal(anterior.id, 'oct');
  assert.equal(serieAnteriorMasReciente([septiembre, octubre], septiembre), null);
});

test('compara el último intento contra el período anterior con altas, bajas y cambios', () => {
  const c = compararConPeriodoAnterior(noviembre, octubre);
  assert.equal(c.disponible, true);
  assert.equal(c.referencia.periodo, '2026-10');
  assert.equal(c.actual.periodo, '2026-11');
  assert.equal(c.comparable, true);
  assert.deepEqual(
    c.altas.map((t) => t.documento),
    ['8-000-1003'],
  );
  assert.equal(c.bajas.length, 1);
  assert.deepEqual(
    c.cambios.map((d) => [d.documento, d.campo, d.antes, d.despues]),
    [['8-000-1001', 'sueldo', '1200.00', '1250.00']],
  );
  assert.ok(c.comprobado.length > 0 && c.noVerificado.length > 0);
});

test('sin período anterior no inventa una comparación y lo explica', () => {
  const c = compararConPeriodoAnterior(septiembre, null);
  assert.equal(c.disponible, false);
  assert.match(c.motivo, /período anterior/);
  assert.equal(
    compararConPeriodoAnterior(octubre, serie('vacia', { periodo: '2026-08', intentos: [] })).disponible,
    false,
  );
});

test('si el intento anterior no conserva trabajadores, no declara coincidencias', () => {
  const sinDetalle = serie('ago', {
    periodo: '2026-08',
    intentos: [intento('ago-1', [], { trabajadores: undefined })],
  });
  const c = compararConPeriodoAnterior(octubre, sinDetalle);
  assert.equal(c.disponible, true);
  assert.equal(c.comparable, false);
  assert.ok(c.conflictos.length > 0);
  assert.equal(c.altas.length, 0);
  assert.equal(c.bajas.length, 0);
});
