import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { COLUMNAS_OBLIGATORIAS, NOMBRES_CAMPO } from '../validacion/reglas.js';
import { COLUMNAS_SIPE, NOMBRES_SIPE, RUBROS } from '../../../shared/planillas.js';
import { Descargar } from './Iconos.jsx';

// Textos de apoyo para preparar el archivo; la validación real vive en shared/reglas.js.
const IDENTIFICACION = COLUMNAS_SIPE.slice(0, 5);
const AYUDA_IDENTIFICACION = {
  tipo_documento: {
    formato: 'Cédula, Pasaporte o Cédula no verificada, según el documento del trabajador.',
    ejemplo: 'Cédula',
  },
  numero_documento: {
    formato: 'Número del documento sin espacios. Si es pasaporte, de 5 a 20 caracteres alfanuméricos.',
    ejemplo: '8-000-1001',
  },
  numero_seguro_social: { formato: 'Número de seguro social del trabajador.', ejemplo: '000001' },
  nombre: { formato: 'Nombre del trabajador; no puede quedar vacío.', ejemplo: 'Ana' },
  apellido: { formato: 'Apellido del trabajador.', ejemplo: 'Ríos' },
};
const FORMATO_RUBRO =
  'Importe numérico con hasta 2 decimales, sin B/. ni separador de miles; vacío o 0.00 si no aplica.';

const AYUDA_5_COLUMNAS = {
  cedula: {
    formato: 'Provincia 1–13 (con AV o PI opcional) o prefijo PE, E o N; luego tomos y asientos.',
    ejemplo: '8-123-456',
  },
  nombre: { formato: 'Nombre completo del trabajador; no puede quedar vacío.', ejemplo: 'Ana Ríos' },
  salario: {
    formato: 'Número mayor que 0, con hasta 2 decimales y sin B/. ni separador de miles.',
    ejemplo: '1250.00',
  },
  dias_laborados: { formato: 'Número entero entre 0 y los días del período (28, 29, 30 o 31).', ejemplo: '30' },
  codigo_ocupacion: { formato: 'Código de 4 dígitos del catálogo de ejemplo.', ejemplo: '2411' },
};

export default function GuiaColumnas({ sesion }) {
  const [abierto, setAbierto] = useState(false);
  const [reglas, setReglas] = useState(null);
  const [intentada, setIntentada] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto || intentada || !sesion) return;
    setIntentada(true);
    setCargando(true);
    setError('');
    api
      .reglas(sesion)
      .then(setReglas)
      .catch(() => setError('No pudimos consultar el estado de las reglas. La carga sigue disponible.'))
      .finally(() => setCargando(false));
  }, [abierto, intentada, sesion]);

  return (
    <section className="tarjeta guia-columnas" aria-labelledby="guia-columnas-titulo">
      <button
        id="guia-columnas-titulo"
        type="button"
        className="guia-columnas-boton"
        aria-expanded={abierto}
        aria-controls="guia-columnas-panel"
        onClick={() => setAbierto((valor) => !valor)}
      >
        <span>Antes de cargar: 25 columnas y reglas activas</span>
        <span className="guia-columnas-icono" aria-hidden="true">
          {abierto ? '−' : '+'}
        </span>
      </button>
      {abierto && (
        <div id="guia-columnas-panel" className="guia-columnas-panel pila">
          <div>
            <h2 className="titulo-tarjeta">Formato de referencia · 25 columnas</h2>
            <p className="texto-secundario">
              Cinco columnas identifican al trabajador y veinte registran los rubros. Conserva los encabezados y el
              orden de la plantilla.
            </p>
            <div className="acciones guia-descargas">
              <a className="enlace-icono" href="/ejemplos/plantilla_referencia_25_columnas.xlsx" download>
                <Descargar /> Plantilla vacía · 25 columnas
              </a>
              <a className="enlace-icono" href="/ejemplos/sipe_referencia_correcta.xlsx" download>
                <Descargar /> Ejemplo largo · 200 empleados
              </a>
            </div>
            <div className="tabla-contenedor">
              <table className="tabla">
                <caption className="sr">Columnas de identificación y el formato esperado en cada una.</caption>
                <thead>
                  <tr>
                    <th scope="col">Columna</th>
                    <th scope="col">Formato esperado</th>
                    <th scope="col">Ejemplo</th>
                  </tr>
                </thead>
                <tbody>
                  {IDENTIFICACION.map((id) => (
                    <tr key={id}>
                      <th scope="row">
                        {NOMBRES_SIPE[id]} <code>{id}</code>
                      </th>
                      <td>{AYUDA_IDENTIFICACION[id].formato}</td>
                      <td className="mono">{AYUDA_IDENTIFICACION[id].ejemplo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h2 className="titulo-tarjeta">Rubros · 20 columnas</h2>
            <p className="texto-secundario">
              Los veinte rubros comparten el mismo formato. {FORMATO_RUBRO} El sueldo es el único obligatorio y debe ser
              mayor que 0 (ejemplo: 1250.00).
            </p>
            <ul className="lista-rubros" aria-label="Rubros del formato y su identificador técnico">
              {RUBROS.map(({ id, nombre }) => (
                <li key={id}>
                  <span>{nombre}</span>
                  <code title={id}>{id}</code>
                  {id === 'sueldo' && <span className="etiqueta etiqueta-exito">Obligatorio</span>}
                </li>
              ))}
            </ul>
          </div>
          <details>
            <summary className="enlace-accion">Formato de 5 columnas (versión de prueba)</summary>
            <p className="texto-pequeno">
              Variante reducida para pruebas rápidas. La plantilla oficial de esta pantalla usa las 25 columnas.
            </p>
            <div className="tabla-contenedor">
              <table className="tabla">
                <caption className="sr">Columnas del formato reducido y el formato esperado en cada una.</caption>
                <thead>
                  <tr>
                    <th scope="col">Columna</th>
                    <th scope="col">Formato esperado</th>
                    <th scope="col">Ejemplo</th>
                  </tr>
                </thead>
                <tbody>
                  {COLUMNAS_OBLIGATORIAS.map((id) => (
                    <tr key={id}>
                      <th scope="row">
                        {NOMBRES_CAMPO[id]} <code>{id}</code>
                      </th>
                      <td>{AYUDA_5_COLUMNAS[id].formato}</td>
                      <td className="mono">{AYUDA_5_COLUMNAS[id].ejemplo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <div>
            <h2 className="titulo-tarjeta">Estado de las reglas en esta carga</h2>
            {cargando && (
              <p className="texto-secundario" role="status">
                Consultando las reglas activas…
              </p>
            )}
            {error && (
              <div className="acciones entre">
                <p className="texto-secundario" role="status">
                  {error}
                </p>
                <button type="button" className="boton boton-secundario" onClick={() => setIntentada(false)}>
                  Reintentar
                </button>
              </div>
            )}
            {reglas && (
              <ul className="lista-reglas" aria-label="Reglas de validación y su estado">
                {reglas.map((regla) => (
                  <li key={regla.id}>
                    <span>{regla.campo}</span>
                    <span className={`etiqueta ${regla.activa ? 'etiqueta-exito' : 'etiqueta-error'}`}>
                      {regla.activa ? 'Activa' : 'Inactiva'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!sesion && <p className="texto-secundario">Inicia sesión para consultar el estado de las reglas.</p>}
            <p className="texto-pequeno">Una regla inactiva no bloquea la carga, pero el dato no se revisa.</p>
          </div>
        </div>
      )}
    </section>
  );
}
