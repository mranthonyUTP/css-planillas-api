import test from 'node:test';
import assert from 'node:assert/strict';
import { cargaCanonica, huellaIntento, sha256Hex } from './huella.js';

const intento = {
  empresaRuc: '155000-1-2',
  periodo: '2026-02',
  tipo: 'Planilla mensual',
  archivo: 'sipe_referencia_correcta.xlsx',
  trabajadores: [
    {
      fila: 2,
      tipoDocumento: 'Cédula',
      documento: '8-1-1',
      seguroSocial: '1',
      nombre: 'Ana',
      apellido: 'Pérez',
      rubros: { sueldo: '1000.00' },
    },
  ],
};

test('SHA-256 coincide con vectores conocidos', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('la huella del intento es estable y de 64 caracteres hexadecimales', async () => {
  const a = await huellaIntento(intento);
  const b = await huellaIntento(structuredClone(intento));
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('cambiar un rubro o el período cambia la huella', async () => {
  const original = await huellaIntento(intento);
  const otroRubro = structuredClone(intento);
  otroRubro.trabajadores[0].rubros.sueldo = '1000.01';
  assert.notEqual(original, await huellaIntento(otroRubro));
  const otroPeriodo = { ...intento, periodo: '2026-03' };
  assert.notEqual(original, await huellaIntento(otroPeriodo));
});

test('la carga canónica no depende del orden de las claves de rubros', () => {
  const primero = structuredClone(intento);
  const segundo = structuredClone(intento);
  segundo.trabajadores[0].rubros = { horas_extras: '', sueldo: '1000.00' };
  assert.equal(cargaCanonica(primero), cargaCanonica(segundo));
});
