import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escaparCsv, balboasDeduccion } from './formato.js';

test('las deducciones muestran el signo dentro del importe', () => {
  assert.equal(balboasDeduccion(95.6), 'B/. -95.60');
  assert.equal(balboasDeduccion('95.60'), 'B/. -95.60');
  assert.equal(balboasDeduccion(-95.6), 'B/. -95.60');
  assert.equal(balboasDeduccion(0), 'B/. 0.00');
  assert.equal(balboasDeduccion(Number.NaN), '—');
});

test('escaparCsv neutraliza fórmulas y comillas', () => {
  assert.equal(escaparCsv('=1+1'), '"\'=1+1"');
  assert.equal(escaparCsv('+SUM(A1)'), '"\'+SUM(A1)"');
  assert.equal(escaparCsv('-2'), '"\'-2"');
  assert.equal(escaparCsv('@cmd'), '"\'@cmd"');
  assert.equal(escaparCsv('Ana "La Jefa"'), '"Ana ""La Jefa"""');
  assert.equal(escaparCsv(1250.5), '"1250.5"');
  assert.equal(escaparCsv(null), '""');
});
