// HU-39 (bitácora) y HU-40 (usuarios en base de datos con BCrypt y bloqueo).
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { crearApp } from '../src/app.js';
import { emitirToken } from '../src/auth.js';
import { crearStoreMemoria } from '../src/store/memoria.js';
import { crearStorePostgres } from '../src/store/postgres.js';
import { aplicarFallo, estaBloqueada, cifrarClave, MAX_INTENTOS } from '../src/usuarios.js';
import { ACCIONES } from '../src/bitacora.js';

const CSV = 'cedula,nombre,salario,dias_laborados,codigo_ocupacion\n8-000-1001,María Pérez,1200.00,30,2411\n';

test('HU-40: el tercer fallo bloquea 15 minutos y el bloqueo vence solo', () => {
  const ahora = new Date('2026-12-03T10:00:00Z');
  let cuenta = { usuario: 'x', intentosFallidos: 0, bloqueadoHasta: null };
  for (let i = 1; i < MAX_INTENTOS; i++) {
    cuenta = aplicarFallo(cuenta, ahora);
    assert.equal(cuenta.intentosFallidos, i);
    assert.equal(estaBloqueada(cuenta, ahora), false);
  }
  cuenta = aplicarFallo(cuenta, ahora);
  assert.equal(cuenta.bloqueadoHasta, '2026-12-03T10:15:00.000Z');
  assert.equal(cuenta.intentosFallidos, 0);
  assert.equal(estaBloqueada(cuenta, new Date('2026-12-03T10:14:59Z')), true);
  assert.equal(estaBloqueada(cuenta, new Date('2026-12-03T10:15:01Z')), false);
});

const almacenes = [['memoria', async () => crearStoreMemoria()]];
if (process.env.TEST_DATABASE_URL)
  almacenes.push(['postgres', () => crearStorePostgres(process.env.TEST_DATABASE_URL)]);

for (const [nombre, crearStore] of almacenes)
  describe(`Usuarios y bitácora · ${nombre}`, () => {
    let servidor, base, store;
    before(async () => {
      store = await crearStore();
      servidor = crearApp({ store, limiteLoginMax: 100 }).listen(0);
      await new Promise((r) => servidor.once('listening', r));
      base = `http://127.0.0.1:${servidor.address().port}`;
    });
    after(async () => {
      await new Promise((r) => servidor.close(r));
      await store.cerrar();
    });
    const ingresar = (ruc, usuario, clave) =>
      fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruc, usuario, clave }),
      });
    const get = (ruta, token) => fetch(`${base}${ruta}`, { headers: { Authorization: `Bearer ${token}` } });
    // Cada prueba usa una empresa y un usuario nuevos, así se puede repetir sobre la misma base.
    const nuevaCuenta = async (rol = 'ELABORADOR') => {
      const ruc = `bitacora-${randomUUID()}`,
        usuario = `prueba-${randomUUID().slice(0, 8)}`;
      await store.crearUsuario({
        usuario,
        nombre: 'Cuenta de prueba',
        claveHash: await cifrarClave('Clave-Segura-1'),
        rol,
        empresaRuc: ruc,
        empresaNombre: 'Empresa de prueba',
      });
      return { ruc, usuario };
    };

    test('las cuentas iniciales están en la base con BCrypt, nunca en texto plano', async () => {
      const cuenta = await store.buscarUsuario('operador');
      assert.equal(cuenta.rol, 'OPERADOR');
      assert.match(cuenta.claveHash, /^\$2[aby]\$10\$/);
      assert.ok(!cuenta.claveHash.includes('demo1234'));
      const lista = await store.listarUsuarios();
      assert.ok(
        ['operador', 'ana.contabilidad', 'elaborador', 'empresa.dos', 'bloqueo'].every((u) =>
          lista.some((c) => c.usuario === u),
        ),
      );
      assert.ok(
        lista.every((c) => !('claveHash' in c)),
        'el listado no debe exponer el hash',
      );
      const r = await ingresar('155123456-2-2020', 'operador', 'demo1234');
      assert.equal(r.status, 200);
      const sesion = await r.json();
      assert.equal(sesion.rol, 'OPERADOR');
      assert.equal(sesion.nombre, 'Operador de planillas');
    });

    test('tres contraseñas incorrectas bloquean la cuenta; desbloquear la habilita', async () => {
      const { ruc, usuario } = await nuevaCuenta();
      assert.equal((await ingresar(ruc, usuario, 'mala-1')).status, 401);
      assert.equal((await ingresar(ruc, usuario, 'mala-2')).status, 401);
      const tercera = await ingresar(ruc, usuario, 'mala-3');
      assert.equal(tercera.status, 423);
      assert.equal((await tercera.json()).codigo, 'cuenta_bloqueada');
      // Bloqueada, ni la contraseña correcta entra.
      assert.equal((await ingresar(ruc, usuario, 'Clave-Segura-1')).status, 423);
      assert.equal(await store.desbloquearUsuario(usuario), true);
      assert.equal((await ingresar(ruc, usuario, 'Clave-Segura-1')).status, 200);

      const acciones = (await store.listarBitacora({ rucs: [ruc] })).map((e) => e.accion).reverse();
      assert.deepEqual(acciones, [
        ACCIONES.INGRESO_FALLIDO,
        ACCIONES.INGRESO_FALLIDO,
        ACCIONES.INGRESO_FALLIDO,
        ACCIONES.CUENTA_BLOQUEADA,
        ACCIONES.INGRESO_BLOQUEADO,
        ACCIONES.INGRESO,
      ]);
    });

    test('un ingreso correcto reinicia el contador de fallos', async () => {
      const { ruc, usuario } = await nuevaCuenta();
      assert.equal((await ingresar(ruc, usuario, 'mala')).status, 401);
      assert.equal((await ingresar(ruc, usuario, 'mala')).status, 401);
      assert.equal((await ingresar(ruc, usuario, 'Clave-Segura-1')).status, 200);
      assert.equal((await ingresar(ruc, usuario, 'mala')).status, 401);
      assert.equal((await store.buscarUsuario(usuario)).intentosFallidos, 1);
    });

    test('usuario inexistente: 401 sin anotar nada; empresa ajena: 403 sin sumar fallos', async () => {
      const { ruc, usuario } = await nuevaCuenta();
      assert.equal((await ingresar(ruc, 'no-existe', 'x')).status, 401);
      assert.equal((await ingresar('otra-empresa', usuario, 'Clave-Segura-1')).status, 403);
      assert.equal((await store.buscarUsuario(usuario)).intentosFallidos, 0);
      assert.equal((await store.listarBitacora({ rucs: [ruc] })).length, 0);
    });

    test('registra carga, envío, decisión y descarga sin duplicar reintentos', async () => {
      const ruc = `bitacora-${randomUUID()}`;
      const token = (usuario, rol, empresa = ruc) =>
        emitirToken({ ruc: empresa, usuario, empresa, roles: [rol], empresas: [{ ruc: empresa, nombre: empresa }] });
      const ana = await token('ana', 'ELABORADOR'),
        operador = await token('operador', 'OPERADOR'),
        ajeno = await token('operador', 'OPERADOR', `otra-${randomUUID()}`);
      const cargar = (clave) => {
        const form = new FormData();
        form.append('archivo', new Blob([CSV]), 'noviembre.csv');
        form.append('periodo', '2026-11');
        form.append('tipo', 'Regular');
        return fetch(`${base}/planillas/validar`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${ana}`, 'Idempotency-Key': clave },
          body: form,
        });
      };
      const decidir = (intento, decision, auth, clave, motivo = '') =>
        fetch(
          `${base}/planillas/${intento.serieId}/${decision === 'enviar' ? 'enviar-operador' : 'decision-operador'}`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json', 'Idempotency-Key': clave },
            body: JSON.stringify({ intentoId: intento.id, decision, motivo }),
          },
        );

      const claveCarga = randomUUID();
      const intento = await (await cargar(claveCarga)).json();
      assert.equal((await cargar(claveCarga)).status, 200); // reintento: no debe anotarse dos veces
      const claveEnvio = randomUUID();
      assert.equal((await decidir(intento, 'enviar', ana, claveEnvio)).status, 200);
      assert.equal((await decidir(intento, 'enviar', ana, claveEnvio)).status, 200);
      assert.equal((await decidir(intento, 'devolver', operador, randomUUID(), 'Falta un trabajador.')).status, 200);
      assert.equal((await get(`/planillas/${intento.serieId}/intentos/${intento.id}/archivo`, operador)).status, 200);

      const r = await get('/bitacora', operador);
      assert.equal(r.status, 200);
      const { entradas, acciones } = await r.json();
      assert.ok(acciones.includes(ACCIONES.CARGA));
      assert.deepEqual(
        entradas.map((e) => [e.usuario, e.accion]),
        [
          ['operador', ACCIONES.DESCARGA],
          ['operador', ACCIONES.DEVOLUCION],
          ['ana', ACCIONES.ENVIO],
          ['ana', ACCIONES.CARGA],
        ],
      );
      assert.match(entradas[3].detalle, /noviembre\.csv \| período 2026-11 \| Regular \| sin errores/);
      assert.equal(entradas[1].detalle, 'Motivo: Falta un trabajador.');
      assert.ok(entradas.every((e) => e.serieId === intento.serieId && !('empresaRuc' in e)));

      // Filtros y límites.
      const filtrada = await (await get(`/bitacora?accion=${encodeURIComponent(ACCIONES.CARGA)}`, operador)).json();
      assert.equal(filtrada.entradas.length, 1);
      assert.equal((await (await get(`/bitacora?serieId=${randomUUID()}`, operador)).json()).entradas.length, 0);
      assert.equal((await (await get('/bitacora?limite=2', operador)).json()).entradas.length, 2);
      assert.equal((await get('/bitacora?accion=Borrar', operador)).status, 400);
      assert.equal((await get('/bitacora?serieId=no-uuid', operador)).status, 400);
      assert.equal((await get('/bitacora?limite=501', operador)).status, 400);

      // Solo el Operador, solo su empresa y sin rutas para cambiarla.
      assert.equal((await get('/bitacora', ana)).status, 403);
      assert.equal((await (await get('/bitacora', ajeno)).json()).entradas.length, 0);
      for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE'])
        assert.equal(
          (await fetch(`${base}/bitacora`, { method: metodo, headers: { Authorization: `Bearer ${operador}` } }))
            .status,
          404,
        );
    });
  });

test(
  'PostgreSQL: el trigger impide editar o borrar la bitácora y los fallos simultáneos se cuentan todos',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const pg = (await import('pg')).default;
    const store = await crearStorePostgres(process.env.TEST_DATABASE_URL);
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      const ruc = `trigger-${randomUUID()}`;
      await store.registrarBitacora({
        id: randomUUID(),
        fecha: new Date().toISOString(),
        empresaRuc: ruc,
        usuario: 'prueba',
        rol: 'OPERADOR',
        accion: ACCIONES.INGRESO,
        serieId: null,
        intentoId: null,
        detalle: '',
      });
      await assert.rejects(
        pool.query("UPDATE bitacora SET detalle = 'x' WHERE empresa_ruc = $1", [ruc]),
        /solo lectura/,
      );
      await assert.rejects(pool.query('DELETE FROM bitacora WHERE empresa_ruc = $1', [ruc]), /solo lectura/);
      await assert.rejects(pool.query('TRUNCATE bitacora'), /solo lectura/);
      assert.equal((await store.listarBitacora({ rucs: [ruc] })).length, 1);

      const usuario = `concurrente-${randomUUID().slice(0, 8)}`;
      await store.crearUsuario({
        usuario,
        nombre: 'Concurrente',
        claveHash: await cifrarClave('x'),
        rol: 'ELABORADOR',
        empresaRuc: ruc,
        empresaNombre: 'Prueba',
      });
      await Promise.all([store.registrarFallo(usuario), store.registrarFallo(usuario)]);
      assert.equal((await store.buscarUsuario(usuario)).intentosFallidos, 2);
      const bloqueada = await store.registrarFallo(usuario);
      assert.ok(estaBloqueada(bloqueada));
      await assert.rejects(
        store.crearUsuario({
          usuario,
          nombre: 'x',
          claveHash: 'x',
          rol: 'ELABORADOR',
          empresaRuc: ruc,
          empresaNombre: 'x',
        }),
        /ya existe/,
      );
    } finally {
      await pool.end();
      await store.cerrar();
    }
  },
);
