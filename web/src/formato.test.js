import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escaparCsv } from './formato.js';

test('escaparCsv neutraliza fórmulas y comillas', () => {
  assert.equal(escaparCsv('=1+1'), '"\'=1+1"');
  assert.equal(escaparCsv('+SUM(A1)'), '"\'+SUM(A1)"');
  assert.equal(escaparCsv('-2'), '"\'-2"');
  assert.equal(escaparCsv('@cmd'), '"\'@cmd"');
  assert.equal(escaparCsv('Ana "La Jefa"'), '"Ana ""La Jefa"""');
  assert.equal(escaparCsv(1250.5), '"1250.5"');
  assert.equal(escaparCsv(null), '""');
});
