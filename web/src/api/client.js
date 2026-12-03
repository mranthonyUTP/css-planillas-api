import { mockApi } from './mock.js';
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const modoSimulado = BASE === '';
const CLAVE_CAMBIOS = `portal-planillas-actualizadas:${BASE || 'demo'}`;

function publicarCambio() {
  window.dispatchEvent(new Event('planillas-actualizadas'));
  try {
    localStorage.setItem(CLAVE_CAMBIOS, crypto.randomUUID());
  } catch {
    /* El resultado guardado se mantiene aunque no pueda avisarse a otra pestaña. */
  }
}

export function escucharCambiosPlanillas(actualizar, { locales = true } = {}) {
  const alVolver = () => {
    if (document.visibilityState === 'visible') actualizar();
  };
  const alGuardar = (evento) => {
    if (evento.key === CLAVE_CAMBIOS) actualizar();
  };
  window.addEventListener('focus', alVolver);
  document.addEventListener('visibilitychange', alVolver);
  window.addEventListener('storage', alGuardar);
  if (locales) window.addEventListener('planillas-actualizadas', actualizar);
  return () => {
    window.removeEventListener('focus', alVolver);
    document.removeEventListener('visibilitychange', alVolver);
    window.removeEventListener('storage', alGuardar);
    if (locales) window.removeEventListener('planillas-actualizadas', actualizar);
  };
}
async function pedir(ruta, { metodo = 'GET', token, cuerpo, cabeceras = {} } = {}) {
  const esForm = cuerpo instanceof FormData;
  let respuesta;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, {
      method: metodo,
      cache: 'no-store',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cuerpo && !esForm ? { 'Content-Type': 'application/json' } : {}),
        ...cabeceras,
      },
      body: cuerpo ? (esForm ? cuerpo : JSON.stringify(cuerpo)) : undefined,
    });
  } catch {
    throw Object.assign(
      new Error(
        'No pudimos confirmar la operación con el servidor. Comprueba la conexión y actualiza la vista o vuelve a intentar.',
      ),
      { estado: 0, codigo: 'sin_conexion' },
    );
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const error = Object.assign(new Error(datos.mensaje ?? 'No pudimos completar la solicitud.'), {
      estado: respuesta.status,
      codigo: datos.codigo,
    });
    if (respuesta.status === 401 && token) window.dispatchEvent(new Event('sesion-expirada'));
    throw error;
  }
  return datos;
}
function nombreDeDisposicion(cabecera) {
  if (!cabecera) return '';
  const extendido = /filename\*=UTF-8''([^;]+)/i.exec(cabecera);
  if (extendido) {
    try {
      return decodeURIComponent(extendido[1]);
    } catch {
      /* Se usa el nombre simple si el extendido no se puede decodificar. */
    }
  }
  return /filename="?([^";]+)"?/i.exec(cabecera)?.[1] ?? '';
}
const apiReal = {
  ingresar: (credenciales) => pedir('/auth/login', { metodo: 'POST', cuerpo: credenciales }),
  validar({ archivo, referencia, periodo, tipo, serieId, clave }, { token }) {
    const form = new FormData();
    form.append('archivo', archivo);
    form.append('periodo', periodo);
    form.append('tipo', tipo);
    if (referencia) form.append('referencia', referencia);
    if (serieId) form.append('serieId', serieId);
    return pedir('/planillas/validar', {
      metodo: 'POST',
      token,
      cuerpo: form,
      cabeceras: clave ? { 'Idempotency-Key': clave } : {},
    });
  },
  series: ({ token }) => pedir('/planillas', { token }),
  detalleSerie: (id, { token }) => pedir(`/planillas/${encodeURIComponent(id)}`, { token }),
  async archivoOriginal(serieId, intentoId, { token }) {
    let respuesta;
    try {
      respuesta = await fetch(
        `${BASE}/planillas/${encodeURIComponent(serieId)}/intentos/${encodeURIComponent(intentoId)}/archivo`,
        { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } },
      );
    } catch {
      throw Object.assign(
        new Error('No pudimos descargar el archivo original. Comprueba la conexión e intenta de nuevo.'),
        { estado: 0, codigo: 'sin_conexion' },
      );
    }
    if (!respuesta.ok) {
      const datos = await respuesta.json().catch(() => ({}));
      if (respuesta.status === 401 && token) window.dispatchEvent(new Event('sesion-expirada'));
      throw Object.assign(new Error(datos.mensaje ?? 'No pudimos descargar el archivo original.'), {
        estado: respuesta.status,
        codigo: datos.codigo,
      });
    }
    return { blob: await respuesta.blob(), nombre: nombreDeDisposicion(respuesta.headers.get('content-disposition')) };
  },
  periodoAnterior: (id, { token }) => pedir(`/planillas/${encodeURIComponent(id)}/periodo-anterior`, { token }),
  comparar: (id, antes, despues, { token }) =>
    pedir(
      `/planillas/${encodeURIComponent(id)}/comparar?${new URLSearchParams({ anterior: antes, actual: despues })}`,
      { token },
    ),
  revisionInterna({ serieId, intentoId, decision, motivo = '', idempotencyKey }, { token }) {
    return pedir(
      `/planillas/${encodeURIComponent(serieId)}/${decision === 'enviar' ? 'enviar-operador' : 'decision-operador'}`,
      {
        metodo: 'POST',
        token,
        cuerpo: { intentoId, decision, motivo },
        cabeceras: { 'Idempotency-Key': idempotencyKey },
      },
    );
  },
  cargas: ({ token }) => pedir('/cargas', { token }),
  bitacora: ({ serieId = '', accion = '' } = {}, { token }) => {
    const filtros = new URLSearchParams();
    if (serieId) filtros.set('serieId', serieId);
    if (accion) filtros.set('accion', accion);
    return pedir(`/bitacora${filtros.size ? `?${filtros}` : ''}`, { token });
  },
  reglas: ({ token }) => pedir('/reglas', { token }),
};
const cliente = modoSimulado ? mockApi : apiReal;
export const api = {
  ...cliente,
  async revisionInterna(...argumentos) {
    const resultado = await cliente.revisionInterna(...argumentos);
    publicarCambio();
    return resultado;
  },
  async validar(...argumentos) {
    const resultado = await cliente.validar(...argumentos);
    publicarCambio();
    return resultado;
  },
};
