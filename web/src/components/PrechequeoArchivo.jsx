import Aviso from './Aviso.jsx';
import { LIMITES_ARCHIVO } from '../validacion/prechequeo.js';

const tamano = (bytes) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

function estadoVisual(analisis) {
  if (!analisis || analisis.estado === 'cargando') return { texto: 'Analizando…', clase: 'etiqueta-info' };
  if (analisis.estado === 'error') return { texto: 'No se pudo leer', clase: 'etiqueta-error' };
  if (analisis.vacio) return { texto: 'Sin trabajadores', clase: 'etiqueta-error' };
  if (analisis.excedeColumnas) return { texto: 'Revisar columnas', clase: 'etiqueta-error' };
  if (analisis.faltantes.length)
    return {
      texto: `${analisis.faltantes.length} ${analisis.faltantes.length === 1 ? 'columna' : 'columnas'} por revisar`,
      clase: 'etiqueta-error',
    };
  return { texto: 'Encabezado completo', clase: 'etiqueta-exito' };
}

export default function PrechequeoArchivo({ archivo, analisis }) {
  if (!archivo) return null;
  const estado = estadoVisual(analisis);
  return (
    <section className="prechequeo" aria-label="Pre-chequeo del archivo">
      <div className="prechequeo-cabecera">
        <div>
          <h2 className="titulo-tarjeta">Pre-chequeo del archivo</h2>
          <p className="texto-secundario">
            {archivo.name} · {tamano(archivo.size)}
          </p>
        </div>
        <span className={`etiqueta ${estado.clase}`} role="status">
          {estado.texto}
        </span>
      </div>
      {(!analisis || analisis.estado === 'cargando') && (
        <p className="texto-secundario">Contando filas y revisando los encabezados en tu navegador…</p>
      )}
      {analisis?.estado === 'error' && <Aviso tipo="error">{analisis.mensaje}</Aviso>}
      {analisis?.estado === 'listo' && (
        <>
          <dl className="prechequeo-datos">
            <div>
              <dt>Formato</dt>
              <dd>{analisis.formato}</dd>
            </div>
            <div>
              <dt>Filas de datos</dt>
              <dd>{analisis.filas}</dd>
            </div>
            <div>
              <dt>Columnas</dt>
              <dd>{analisis.columnas}</dd>
            </div>
            <div>
              <dt>Tamaño</dt>
              <dd>{tamano(archivo.size)}</dd>
            </div>
          </dl>
          {analisis.faltantes.length > 0 && (
            <div>
              <p>
                <strong>
                  Faltan {analisis.faltantes.length}{' '}
                  {analisis.faltantes.length === 1 ? 'columna obligatoria' : 'columnas obligatorias'}:
                </strong>
              </p>
              <ul className="lista-faltantes">
                {analisis.faltantes.map(({ id, campo }) => (
                  <li key={id}>
                    {campo} <code>{id}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {analisis.excedeColumnas && (
            <p>
              <strong>El archivo tiene {analisis.columnas} columnas.</strong> El máximo técnico es{' '}
              {LIMITES_ARCHIVO.columnas}.
            </p>
          )}
          {analisis.vacio && (
            <p>
              <strong>El archivo no tiene filas de datos.</strong> Agrega al menos un trabajador debajo del encabezado.
            </p>
          )}
          {!analisis.vacio && !analisis.excedeColumnas && analisis.faltantes.length === 0 && (
            <p className="texto-secundario">El encabezado conserva todas las columnas obligatorias de este formato.</p>
          )}
        </>
      )}
      <p className="texto-pequeno">
        El análisis se hizo en tu navegador; el archivo todavía no se envió. Límites: 5 MB, 10 000 registros y 100
        columnas.
      </p>
    </section>
  );
}
