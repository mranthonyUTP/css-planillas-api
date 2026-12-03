// Cuentas de usuario guardadas en la base de datos (tabla usuarios).
// Igual que en el proyecto de Registro de Naves: contraseña con BCrypt y bloqueo
// de 15 minutos después de 3 intentos fallidos.
import bcrypt from 'bcryptjs';

export const MAX_INTENTOS = 3;
export const MINUTOS_BLOQUEO = 15;
export const ROLES_USUARIO = ['ELABORADOR', 'OPERADOR'];

export const EMPRESAS_DEMO = [
  { ruc: '155123456-2-2020', nombre: 'Distribuidora Istmeña, S.A.' },
  { ruc: '155987654-1-2021', nombre: 'Comercial Bahía Azul, S.A.' },
];

// Cuentas que se crean solas al arrancar si todavía no existen.
// "bloqueo" sirve para probar el bloqueo sin bloquear las cuentas de trabajo.
const CUENTAS_INICIALES = [
  { usuario: 'operador', nombre: 'Operador de planillas', rol: 'OPERADOR', empresa: EMPRESAS_DEMO[0] },
  { usuario: 'ana.contabilidad', nombre: 'Ana Contabilidad', rol: 'ELABORADOR', empresa: EMPRESAS_DEMO[0] },
  { usuario: 'elaborador', nombre: 'Elaborador de planillas', rol: 'ELABORADOR', empresa: EMPRESAS_DEMO[0] },
  { usuario: 'bloqueo', nombre: 'Usuario de prueba de bloqueo', rol: 'ELABORADOR', empresa: EMPRESAS_DEMO[0] },
  { usuario: 'empresa.dos', nombre: 'Elaborador de Bahía Azul', rol: 'ELABORADOR', empresa: EMPRESAS_DEMO[1] },
];

// BCrypt con costo 10. El hash de cada cuenta inicial se calcula una sola vez por proceso.
const hashes = new Map();
export const cifrarClave = (clave) => bcrypt.hash(clave, 10);
export const compararClave = (clave, hash) => bcrypt.compare(clave, hash);
// Hash de relleno: si el usuario no existe se compara igual, para que la respuesta
// tarde lo mismo y no revele qué usuarios existen.
let hashRelleno;
export const hashDeRelleno = () => (hashRelleno ??= bcrypt.hashSync('cuenta-inexistente', 10));

export function usuariosIniciales(clave) {
  return CUENTAS_INICIALES.map((c) => {
    const llave = `${c.usuario}\u0000${clave}`;
    if (!hashes.has(llave)) hashes.set(llave, bcrypt.hashSync(clave, 10));
    return {
      usuario: c.usuario,
      nombre: c.nombre,
      rol: c.rol,
      empresaRuc: c.empresa.ruc,
      empresaNombre: c.empresa.nombre,
      claveHash: hashes.get(llave),
      activo: true,
      intentosFallidos: 0,
      bloqueadoHasta: null,
    };
  });
}

// Cuenta un intento fallido. Al llegar al máximo bloquea la cuenta y reinicia el contador,
// así que al vencer el bloqueo la persona vuelve a tener 3 intentos.
export function aplicarFallo(cuenta, ahora = new Date()) {
  const intentos = cuenta.intentosFallidos + 1;
  if (intentos >= MAX_INTENTOS)
    return {
      ...cuenta,
      intentosFallidos: 0,
      bloqueadoHasta: new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60_000).toISOString(),
    };
  return { ...cuenta, intentosFallidos: intentos };
}

export const estaBloqueada = (cuenta, ahora = new Date()) =>
  Boolean(cuenta?.bloqueadoHasta) && new Date(cuenta.bloqueadoHasta) > ahora;

// Lo que se puede mostrar de una cuenta: nunca el hash de la contraseña.
export const cuentaPublica = ({ claveHash, ...cuenta }) => cuenta;
