import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { crearApp } from '../src/app.js';
import { emitirToken } from '../src/auth.js';
import { crearStoreMemoria } from '../src/store/memoria.js';

const METODOS = ['get', 'post', 'put', 'patch', 'delete'];
const RUTAS = [
  '/salud',
  '/metricas',
  '/auth/login',
  '/reglas',
  '/planillas',
  '/planillas/validar',
  '/planillas/{id}',
  '/planillas/{id}/comparar',
  '/planillas/{id}/periodo-anterior',
  '/planillas/{id}/intentos/{intentoId}/archivo',
  '/cargas',
  '/bitacora',
  '/planillas/{id}/enviar-operador',
  '/planillas/{id}/decision-operador',
];
const spec = parse(await readFile(new URL('../openapi.yaml', import.meta.url), 'utf8'));
const operaciones = Object.entries(spec.paths).flatMap(([ruta, item]) =>
  METODOS.filter((metodo) => item[metodo]).map((metodo) => ({ ruta, metodo, ...item[metodo] })),
);
const usaBearer = (op) => op.security?.some((esquema) => esquema.bearerAuth);

describe('Contrato OpenAPI', () => {
  test('documenta exactamente las rutas publicadas por la API', async () => {
    assert.match(spec.openapi, /^3\.1\./);
    assert.deepEqual(Object.keys(spec.paths).sort(), [...RUTAS].sort());
    const store = await crearStoreMemoria(),
      app = crearApp({ store });
    const montadas = new Set();
    for (const capa of app.router.stack) {
      if (!capa.route) continue;
      const ruta = capa.route.path.replace(/:(\w+)/g, '{$1}');
      for (const metodo of Object.keys(capa.route.methods)) montadas.add(`${metodo} ${ruta}`);
    }
    assert.deepEqual([...montadas].sort(), operaciones.map((op) => `${op.metodo} ${op.ruta}`).sort());
    await store.cerrar();
  });

  test('cada operación declara identificador único, éxito y error de autenticación', () => {
    const ids = operaciones.map((op) => op.operationId);
    assert.ok(ids.every((id) => typeof id === 'string' && id.length > 0));
    assert.equal(new Set(ids).size, ids.length);
    for (const op of operaciones) {
      const codigos = Object.keys(op.responses);
      assert.ok(
        codigos.some((codigo) => codigo.startsWith('2')),
        `${op.operationId} no documenta una respuesta exitosa.`,
      );
      assert.ok(
        codigos.every((codigo) => op.responses[codigo].description),
        `${op.operationId} tiene una respuesta sin descripción.`,
      );
      if (usaBearer(op)) assert.ok(op.responses['401'], `${op.operationId} no documenta el 401.`);
    }
  });

  test('declara la carga multipart y la clave de idempotencia', () => {
    const validar = spec.paths['/planillas/validar'].post;
    const formulario = validar.requestBody.content['multipart/form-data'].schema;
    assert.deepEqual(formulario.required, ['archivo', 'periodo', 'tipo']);
    for (const operationId of ['enviarAlOperador', 'decidirRevisionOperador']) {
      const op = operaciones.find((candidata) => candidata.operationId === operationId);
      const clave = op.parameters.find((parametro) => parametro.name === 'Idempotency-Key');
      assert.equal(clave?.in, 'header');
      assert.equal(clave?.required, true);
    }
  });
});

describe('Contrato en ejecución', () => {
  let servidor, base, store;
  before(async () => {
    store = await crearStoreMemoria();
    servidor = crearApp({ store }).listen(0);
    await new Promise((resolve) => servidor.once('listening', resolve));
    base = `http://127.0.0.1:${servidor.address().port}`;
  });
  after(async () => {
    await new Promise((resolve) => servidor.close(resolve));
    await store.cerrar();
  });

  test('cada operación documentada responde con un estado y formato declarados', async () => {
    const ruc = `contrato-${randomUUID()}`;
    const token = await emitirToken({
      ruc,
      usuario: 'contrato',
      empresa: ruc,
      roles: ['ELABORADOR'],
      empresas: [{ ruc, nombre: ruc }],
    });
    for (const op of operaciones) {
      const cabeceras = {};
      if (usaBearer(op)) cabeceras.Authorization = `Bearer ${token}`;
      const solicitud = { method: op.metodo.toUpperCase(), headers: cabeceras };
      if (op.metodo === 'post') {
        cabeceras['Idempotency-Key'] = randomUUID();
        if (op.requestBody?.content?.['multipart/form-data']) {
          solicitud.body = new FormData();
        } else {
          cabeceras['Content-Type'] = 'application/json';
          solicitud.body = '{}';
        }
      }
      const ruta = op.ruta.replace('{id}', randomUUID());
      const respuesta = await fetch(`${base}${ruta}`, solicitud);
      const tipo = respuesta.headers.get('content-type') ?? '';
      assert.ok(
        Object.hasOwn(op.responses, String(respuesta.status)),
        `${op.operationId} respondió ${respuesta.status}, no documentado.`,
      );
      assert.match(tipo, /application\/json|text\/plain/, `${op.operationId} no respondió JSON ni texto.`);
      if (tipo.includes('application/json')) {
        const cuerpo = await respuesta.json();
        if (respuesta.status >= 400)
          assert.equal(typeof cuerpo.mensaje, 'string', `${op.operationId} no devolvió el error documentado.`);
      } else {
        await respuesta.arrayBuffer();
      }
    }
  });
});
