import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { crearStorePostgres } from '../src/store/postgres.js';

const intentoDe = (ruc, sueldo, validadaEn = new Date().toISOString()) => ({
  id: randomUUID(),
  empresaRuc: ruc,
  empresaNombre: 'Prueba de persistencia',
  usuario: 'elaborador',
  archivo: 'prueba.csv',
  periodo: '2026-11',
  tipo: 'Regular',
  validadaEn,
  valida: true,
  formato: 'demo-5-columnas',
  filas: 1,
  filasConError: 0,
  totalSalarios: sueldo,
  errores: [],
  trabajadores: [
    {
      fila: 2,
      clave: 'cedula:8-000-1',
      documento: '8-000-1',
      nombreCompleto: 'Persona ficticia',
      sueldo: String(sueldo),
      rubros: { sueldo: String(sueldo) },
      errores: [],
      valido: true,
    },
  ],
});

test(
  'PostgreSQL conserva versiones entre conexiones y serializa cargas concurrentes',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const url = process.env.TEST_DATABASE_URL,
      uno = await crearStorePostgres(url),
      dos = await crearStorePostgres(url);
    const ruc = `concurrencia-${randomUUID()}`;
    const intento = (sueldo) => intentoDe(ruc, sueldo);
    let serieId;
    try {
      const a = await uno.guardarIntento({ intento: intento(1000) });
      serieId = a.serieId;
      const siguientes = await Promise.all([
        uno.guardarIntento({ serieId, intento: intento(1100) }),
        dos.guardarIntento({ serieId, intento: intento(1200) }),
      ]);
      assert.deepEqual(siguientes.map((i) => i.numero).sort(), [2, 3]);
      const serie = await dos.obtenerPlanilla(serieId, [ruc]);
      assert.equal(serie.intentos.length, 3);
      assert.equal(serie.eventos.length, 3);
      assert.equal(serie.intentos[0].trabajadores[0].sueldo, '1000');
      assert.equal(await dos.obtenerPlanilla(serieId, ['otra-empresa']), null);
    } finally {
      await uno.cerrar();
      await dos.cerrar();
    }
    const tres = await crearStorePostgres(url);
    try {
      const recuperada = await tres.obtenerPlanilla(serieId, [ruc]);
      assert.equal(recuperada.intentos.length, 3);
      assert.equal(recuperada.eventos.length, 3);
    } finally {
      await tres.cerrar();
    }
  },
);

test(
  'los listados de PostgreSQL devuelven solo resúmenes y el último intento',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const store = await crearStorePostgres(process.env.TEST_DATABASE_URL);
    const ruc = `listado-${randomUUID()}`;
    try {
      const a = await store.guardarIntento({
        intento: intentoDe(ruc, 1000, '2026-11-01T10:00:00.000Z'),
      });
      const b = await store.guardarIntento({
        serieId: a.serieId,
        intento: intentoDe(ruc, 1100, '2026-11-02T10:00:00.000Z'),
      });
      const [resumen] = await store.listarPlanillas([ruc]);
      assert.equal(resumen.id, a.serieId);
      assert.equal(resumen.numeroIntentos, 2);
      assert.equal(resumen.estado, b.estado);
      assert.equal(resumen.intentos, undefined);
      assert.equal(resumen.eventos, undefined);
      assert.equal(resumen.ultimoIntentoResumen.totalSalarios, 1100);

      const cargas = await store.listarCargas([ruc]);
      assert.deepEqual(
        cargas.map((c) => c.intentoId),
        [b.id, a.id],
      );
      assert.equal(cargas[0].archivo, 'prueba.csv');
      assert.equal(cargas[0].periodo, '2026-11');
      assert.equal(cargas[0].tipo, 'Pre-validación');
      assert.equal(cargas[0].resultado, b.estado);
      assert.deepEqual(await store.listarCargas(['otra-empresa']), []);
    } finally {
      await store.cerrar();
    }
  },
);
