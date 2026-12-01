import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerCsv } from '../src/validacion/lector.js';

const encabezado = 'cedula,nombre,salario,dias_laborados,codigo_ocupacion\n';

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
