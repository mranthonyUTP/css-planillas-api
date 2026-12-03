// Bitácora de auditoría: registra quién hizo qué, cuándo y sobre qué planilla.
// Solo se agrega; ninguna ruta de la API la edita ni la borra. En PostgreSQL,
// además, un trigger rechaza cualquier UPDATE o DELETE sobre la tabla.
import { randomUUID } from 'node:crypto';

export const ACCIONES = {
  INGRESO: 'Inicio de sesión',
  INGRESO_FALLIDO: 'Inicio de sesión fallido',
  CUENTA_BLOQUEADA: 'Cuenta bloqueada',
  INGRESO_BLOQUEADO: 'Intento con cuenta bloqueada',
  CARGA: 'Carga de planilla',
  ENVIO: 'Envío al operador',
  AUTORIZACION: 'Autorización interna',
  DEVOLUCION: 'Devolución',
  DESCARGA: 'Descarga del archivo original',
  ALTA_USUARIO: 'Alta de usuario',
  CAMBIO_USUARIO: 'Cambio de usuario',
};
export const LISTA_ACCIONES = Object.values(ACCIONES);
export const ACCION_DE_REVISION = {
  'enviar-operador': ACCIONES.ENVIO,
  'autorizar-operador': ACCIONES.AUTORIZACION,
  'devolver-operador': ACCIONES.DEVOLUCION,
};

export function nuevaEntrada({
  empresaRuc,
  usuario,
  rol = null,
  accion,
  serieId = null,
  intentoId = null,
  detalle = '',
}) {
  return {
    id: randomUUID(),
    fecha: new Date().toISOString(),
    empresaRuc,
    usuario: usuario || 'sistema',
    rol,
    accion,
    serieId,
    intentoId,
    detalle: String(detalle ?? '').slice(0, 500),
  };
}

// Lo que ve el operador: la empresa ya la conoce, así que no se repite.
export const entradaPublica = ({ empresaRuc, ...entrada }) => entrada;
