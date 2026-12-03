// HU-40: administración de usuarios en la base de datos PostgreSQL.
// Uso (con DATABASE_URL definida):
//   npm run usuarios -- listar
//   npm run usuarios -- crear <usuario> <ELABORADOR|OPERADOR> <ruc> "<Nombre completo>" <contraseña>
//   npm run usuarios -- desbloquear <usuario>
import { crearStorePostgres } from '../src/store/postgres.js';
import { EMPRESAS_DEMO, ROLES_USUARIO, cifrarClave } from '../src/usuarios.js';
import { ACCIONES, nuevaEntrada } from '../src/bitacora.js';

const [comando, ...args] = process.argv.slice(2);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Define DATABASE_URL. Con Docker: postgres://planillas:planillas@localhost:5432/planillas');
  process.exit(1);
}

const store = await crearStorePostgres(url);
try {
  if (comando === 'listar') {
    const filas = (await store.listarUsuarios()).map((u) => ({
      usuario: u.usuario,
      nombre: u.nombre,
      rol: u.rol,
      empresa: u.empresaRuc,
      activo: u.activo,
      fallos: u.intentosFallidos,
      bloqueadoHasta: u.bloqueadoHasta ?? '',
    }));
    console.table(filas);
  } else if (comando === 'crear') {
    const [usuario, rol, ruc, nombre, clave] = args;
    const empresa = EMPRESAS_DEMO.find((e) => e.ruc === ruc);
    if (!usuario || !ROLES_USUARIO.includes(rol) || !empresa || !nombre || !clave || clave.length < 8)
      throw new Error(
        `Revisa los datos. Rol: ${ROLES_USUARIO.join(' o ')}. RUC: ${EMPRESAS_DEMO.map((e) => e.ruc).join(' o ')}. Contraseña: 8 caracteres o más.`,
      );
    await store.crearUsuario({
      usuario,
      nombre,
      rol,
      empresaRuc: empresa.ruc,
      empresaNombre: empresa.nombre,
      claveHash: await cifrarClave(clave),
    });
    await store.registrarBitacora(
      nuevaEntrada({
        empresaRuc: empresa.ruc,
        usuario: 'administrador',
        accion: ACCIONES.ALTA_USUARIO,
        detalle: `${usuario} (${rol})`,
      }),
    );
    console.log(`Usuario ${usuario} creado como ${rol} (${empresa.nombre})`);
  } else if (comando === 'desbloquear') {
    const [usuario] = args;
    const cuenta = usuario && (await store.buscarUsuario(usuario));
    if (!cuenta) throw new Error(`No existe el usuario ${usuario ?? ''}.`);
    await store.desbloquearUsuario(usuario);
    await store.registrarBitacora(
      nuevaEntrada({
        empresaRuc: cuenta.empresaRuc,
        usuario: 'administrador',
        accion: ACCIONES.CAMBIO_USUARIO,
        detalle: `Desbloqueo de ${usuario}`,
      }),
    );
    console.log(`Usuario ${usuario} desbloqueado.`);
  } else {
    console.log('Comandos: listar | crear <usuario> <rol> <ruc> "<nombre>" <contraseña> | desbloquear <usuario>');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await store.cerrar();
}
