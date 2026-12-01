import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { balboas, nombrePeriodo } from '../formato.js';

const buscarTexto = (v) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const valor = (campo, v) => (campo === 'sueldo' ? balboas(v) : v === '' || v == null ? '(vacío)' : String(v));

export default function ComparacionPeriodo({ serieId, sesion }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  useEffect(() => {
    let vigente = true;
    setDatos(null);
    setError('');
    setBusqueda('');
    api
      .periodoAnterior(serieId, sesion)
      .then((r) => {
        if (vigente) setDatos(r);
      })
      .catch((err) => {
        if (vigente) setError(err.message);
      });
    return () => {
      vigente = false;
    };
  }, [serieId, sesion]);
  const coincide = (nombre, documento) => buscarTexto(`${nombre} ${documento}`).includes(buscarTexto(busqueda));
  return (
    <section className="tarjeta pila comparacion-periodo" aria-label="Comprobación con el período anterior">
      <div className="cabecera-pagina">
        <div>
          <h2 className="titulo-tarjeta">Comprobación con el período anterior</h2>
          <p className="texto-secundario">
            {datos?.disponible
              ? `${nombrePeriodo(datos.referencia.periodo)} · ${datos.referencia.archivo} · Intento ${datos.anterior?.numero ?? ''}`
              : 'Se compara el último intento con la última planilla cargada del período inmediatamente anterior.'}
          </p>
        </div>
        {datos?.disponible && (
          <div className="acciones" style={{ marginTop: 0 }}>
            <span className="etiqueta">
              {datos.cambios.length} cambios · {datos.altas.length} altas · {datos.bajas.length} bajas
            </span>
          </div>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!datos && !error && <p role="status">Buscando la planilla del período anterior…</p>}
      {datos && !datos.disponible && (
        <div role="status">
          <strong>No hay una planilla anterior con la que comparar.</strong>
          <p>{datos.motivo}</p>
          <p className="texto-pequeno">
            Carga la planilla del período anterior de esta misma empresa y tipo para habilitar la comprobación.
          </p>
        </div>
      )}
      {datos?.disponible && !datos.comparable && (
        <div role="status">
          <strong>No se pudo emparejar a los trabajadores con certeza.</strong>
          <p>Corrige los conflictos antes de comparar; no se han determinado altas, bajas ni cambios.</p>
          <ul>
            {datos.conflictos.map((c, i) => (
              <li key={i}>
                {c.lado === 'anterior' ? 'Período anterior' : 'Período actual'}
                {c.fila ? ` · fila ${c.fila}` : ''}: {c.motivo}
              </li>
            ))}
          </ul>
        </div>
      )}
      {datos?.disponible && datos.comparable && (
        <>
          <p>
            {datos.cambios.length + datos.altas.length + datos.bajas.length
              ? `Se relacionaron ${datos.totales.antes.trabajadores} trabajadores del período anterior con ${datos.totales.despues.trabajadores} del período actual. Revisa las diferencias antes de presentar la planilla.`
              : `Los ${datos.totales.despues.trabajadores} trabajadores y sus rubros coinciden con el período anterior. Esto no demuestra que los datos sean correctos.`}
          </p>
          <div className="campo">
            <label htmlFor="buscar-periodo-anterior">Buscar trabajador en la comparación</label>
            <input
              id="buscar-periodo-anterior"
              type="search"
              placeholder="Nombre o documento"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          {datos.cambios.filter((d) => coincide(d.nombre, d.documento)).length > 0 && (
            <div
              className="tabla-contenedor"
              tabIndex={0}
              role="region"
              aria-label="Rubros modificados respecto del período anterior"
            >
              <table className="tabla">
                <caption className="sr">Cambios de rubros por trabajador respecto del período anterior</caption>
                <thead>
                  <tr>
                    <th scope="col">Trabajador</th>
                    <th scope="col">Campo</th>
                    <th scope="col">Período anterior</th>
                    <th scope="col">Período actual</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.cambios
                    .filter((d) => coincide(d.nombre, d.documento))
                    .map((d, i) => (
                      <tr key={`${d.clave}-${d.campo}-${i}`}>
                        <td>
                          <strong>{d.nombre || '(Sin nombre)'}</strong>
                          <div className="texto-pequeno">{d.documento}</div>
                        </td>
                        <td>{d.campoNombre}</td>
                        <td className="mono sin-salto">{valor(d.campo, d.antes)}</td>
                        <td className="mono sin-salto">{valor(d.campo, d.despues)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
          {[
            ['Altas', datos.altas],
            ['Bajas', datos.bajas],
          ].map(([titulo, lista]) => {
            const visibles = lista.filter((t) => coincide(t.nombreCompleto, t.documento));
            return (
              visibles.length > 0 && (
                <details key={titulo} open>
                  <summary>
                    {titulo} · {visibles.length} {visibles.length === 1 ? 'trabajador' : 'trabajadores'}
                  </summary>
                  <ul>
                    {visibles.map((t) => (
                      <li key={t.clave}>
                        {t.nombreCompleto || '(Sin nombre)'} · {t.documento || 'Sin documento'} ·{' '}
                        <span className="mono">{balboas(t.sueldo)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )
            );
          })}
          {datos.sinCambios > 0 && (
            <p className="texto-pequeno">
              {datos.sinCambios} {datos.sinCambios === 1 ? 'trabajador conserva' : 'trabajadores conservan'} todos sus
              rubros sin cambios.
            </p>
          )}
          <details className="contraste-limites">
            <summary>Qué se comprobó y qué queda sin verificar</summary>
            <ul>
              {datos.comprobado.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p>Sin verificar:</p>
            <ul>
              {datos.noVerificado.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p>
              La comprobación usa la última planilla cargada del período anterior en este portal, no la nómina oficial.
              Coincidir no demuestra que el dato sea correcto.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
