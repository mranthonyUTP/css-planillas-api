// HU-39: bitácora de auditoría. Solo lectura y solo para el Operador.
import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import Marco from '../components/Marco.jsx';
import Aviso from '../components/Aviso.jsx';
import { api, escucharCambiosPlanillas } from '../api/client.js';
import { useSesion } from '../state/Sesion.jsx';
import { fechaHora, nombreRol } from '../formato.js';

const ETIQUETAS = {
  'Inicio de sesión fallido': 'etiqueta-error',
  'Cuenta bloqueada': 'etiqueta-error',
  'Intento con cuenta bloqueada': 'etiqueta-error',
  Devolución: 'etiqueta-error',
  'Autorización interna': 'etiqueta-exito',
};

export default function Bitacora() {
  const { sesion } = useSesion();
  const [parametros, setParametros] = useSearchParams();
  const serieId = parametros.get('serie') ?? '';
  const [accion, setAccion] = useState('');
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  useEffect(() => escucharCambiosPlanillas(() => setRecarga((n) => n + 1)), []);
  useEffect(() => {
    if (sesion.rol !== 'OPERADOR') return undefined;
    let activo = true;
    setError('');
    api
      .bitacora({ serieId, accion }, sesion)
      .then((d) => {
        if (activo) setDatos(d);
      })
      .catch((e) => {
        if (activo) setError(e.message);
      });
    return () => {
      activo = false;
    };
  }, [sesion, serieId, accion, recarga]);
  if (sesion.rol !== 'OPERADOR') return <Navigate to="/historial" replace />;
  const entradas = datos?.entradas ?? [];
  return (
    <Marco>
      <div className="pila">
        <div className="cabecera-pagina">
          <div>
            <h1 className="titulo">Bitácora</h1>
            <p className="subtitulo">
              Quién hizo qué y cuándo en tu empresa. Es de solo lectura: nadie puede editar ni borrar registros.
            </p>
          </div>
          <button className="boton boton-secundario" onClick={() => setRecarga((n) => n + 1)}>
            Actualizar
          </button>
        </div>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <section className="tarjeta sin-relleno">
          <form className="filtros" role="search" onSubmit={(e) => e.preventDefault()}>
            <div className="campo">
              <label htmlFor="bitacora-accion">Acción</label>
              <select id="bitacora-accion" value={accion} onChange={(e) => setAccion(e.target.value)}>
                <option value="">Todas las acciones</option>
                {(datos?.acciones ?? []).map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            {serieId && (
              <p className="texto-pequeno">
                Mostrando solo una planilla.{' '}
                <button type="button" className="enlace-accion" onClick={() => setParametros({})}>
                  Ver todas
                </button>
              </p>
            )}
          </form>
          <div className="tabla-contenedor" tabIndex={0} role="region" aria-label="Registros de la bitácora">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Usuario</th>
                  <th>Acción</th>
                  <th>Detalle</th>
                  <th>Planilla</th>
                </tr>
              </thead>
              <tbody>
                {entradas.map((e) => (
                  <tr key={e.id}>
                    <td className="mono">{fechaHora(e.fecha)}</td>
                    <td>
                      <strong>{e.usuario}</strong>
                      {e.rol && <p className="texto-pequeno">{nombreRol(e.rol)}</p>}
                    </td>
                    <td>
                      <span className={`etiqueta ${ETIQUETAS[e.accion] ?? 'etiqueta-info'}`}>{e.accion}</span>
                    </td>
                    <td className="romper">{e.detalle || '—'}</td>
                    <td>
                      {e.serieId ? (
                        <span className="pila" style={{ gap: 4 }}>
                          <Link className="enlace-accion" to={`/revision/${encodeURIComponent(e.serieId)}`}>
                            Ver planilla
                          </Link>
                          {!serieId && (
                            <button
                              type="button"
                              className="enlace-accion"
                              onClick={() => setParametros({ serie: e.serieId })}
                            >
                              Solo esta planilla
                            </button>
                          )}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
                {!entradas.length && (
                  <tr>
                    <td colSpan={5} className="celda-vacia">
                      {!datos
                        ? error
                          ? 'No se pudo cargar la bitácora.'
                          : 'Cargando bitácora…'
                        : 'No hay registros con ese filtro.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="tabla-pie">
            <span role="status">Mostrando {entradas.length} registros, del más reciente al más antiguo.</span>
          </div>
        </section>
      </div>
    </Marco>
  );
}
