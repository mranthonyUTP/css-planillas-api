import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Marco from '../components/Marco.jsx';
import Pasos from '../components/Pasos.jsx';
import Aviso from '../components/Aviso.jsx';
import GuiaColumnas from '../components/GuiaColumnas.jsx';
import PrechequeoArchivo from '../components/PrechequeoArchivo.jsx';
import { Descargar, Documento, Subir } from '../components/Iconos.jsx';
import { api } from '../api/client.js';
import { useSesion } from '../state/Sesion.jsx';
import { nombrePeriodo, periodosRecientes } from '../formato.js';
import { prechequearArchivo } from '../validacion/prechequeo.js';

const TAMANO_MAXIMO_MB = 5;

export default function Cargar() {
  const { sesion, guardarValidacion, guardarReferencia, obtenerReferencia } = useSesion();
  const navegar = useNavigate();
  const [parametros] = useSearchParams();
  const serieId = parametros.get('serie') || '';
  const esCorreccion = Boolean(serieId);
  const periodos = periodosRecientes();
  const [periodo, setPeriodo] = useState(periodos[0]);
  const [tipo, setTipo] = useState('Regular');
  const [serie, setSerie] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [analisis, setAnalisis] = useState(null);
  const analisisId = useRef(0);
  const [referencia, setReferencia] = useState(null);
  const referenciaInput = useRef(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [cargandoSerie, setCargandoSerie] = useState(esCorreccion);
  const claveEnvio = useRef(null);
  const claveDeCarga = () => {
    const huella = [
      archivo?.name,
      archivo?.size,
      archivo?.lastModified,
      referencia?.name,
      referencia?.size,
      periodo,
      tipo,
      serieId,
    ].join('|');
    if (claveEnvio.current?.huella !== huella) claveEnvio.current = { huella, clave: crypto.randomUUID() };
    return claveEnvio.current.clave;
  };
  const limpiarAnalisis = () => {
    analisisId.current += 1;
    setAnalisis(null);
  };
  const analizar = (nuevoArchivo) => {
    const id = ++analisisId.current;
    setAnalisis({ estado: 'cargando' });
    prechequearArchivo(nuevoArchivo)
      .then((resultado) => {
        if (id === analisisId.current) setAnalisis({ estado: 'listo', ...resultado });
      })
      .catch((err) => {
        if (id === analisisId.current) setAnalisis({ estado: 'error', mensaje: err.message });
      });
  };

  useEffect(() => {
    let activo = true;
    setArchivo(null);
    setReferencia(obtenerReferencia(serieId));
    setError('');
    setSerie(null);
    limpiarAnalisis();
    if (!serieId) {
      setCargandoSerie(false);
      return undefined;
    }
    setCargandoSerie(true);
    api
      .detalleSerie(serieId, sesion)
      .then((detalle) => {
        if (!activo) return;
        setSerie(detalle);
        setPeriodo(detalle.periodo);
        setTipo(detalle.tipo);
      })
      .catch((err) => {
        if (activo) setError(err.message);
      })
      .finally(() => {
        if (activo) setCargandoSerie(false);
      });
    return () => {
      activo = false;
    };
  }, [serieId, sesion, obtenerReferencia]);

  const empresa = serie ? { ruc: serie.empresaRuc, nombre: serie.empresaNombre } : sesion.empresa;
  const bloqueado = cargando || cargandoSerie || (esCorreccion && !serie);
  const ultimoIntento = serie?.intentos.find((intento) => intento.id === serie.ultimoIntentoId);
  const elegir = (nuevoArchivo) => {
    setError('');
    if (!nuevoArchivo) return;
    if (nuevoArchivo.size > TAMANO_MAXIMO_MB * 1024 * 1024) {
      setArchivo(null);
      limpiarAnalisis();
      setError(`El archivo supera ${TAMANO_MAXIMO_MB} MB. Selecciona un archivo de menor tamaño.`);
      return;
    }
    if (!/\.(csv|xlsx)$/i.test(nuevoArchivo.name)) {
      setArchivo(null);
      limpiarAnalisis();
      setError('Selecciona un archivo .csv o .xlsx.');
      return;
    }
    setArchivo(nuevoArchivo);
    analizar(nuevoArchivo);
  };
  const soltar = (e) => {
    e.preventDefault();
    setArrastrando(false);
    if (!bloqueado) elegir(e.dataTransfer.files?.[0]);
  };
  const elegirReferencia = (nuevaReferencia) => {
    setReferencia(null);
    setError('');
    if (!nuevaReferencia) return;
    if (nuevaReferencia.size > TAMANO_MAXIMO_MB * 1024 * 1024 || !/\.(csv|xlsx)$/i.test(nuevaReferencia.name)) {
      setError('La referencia debe ser .csv o .xlsx y no superar 5 MB.');
      if (referenciaInput.current) referenciaInput.current.value = '';
      return;
    }
    setReferencia(nuevaReferencia);
  };
  const quitarReferencia = () => {
    setReferencia(null);
    if (serieId) guardarReferencia(serieId, null);
    if (referenciaInput.current) referenciaInput.current.value = '';
  };
  const validar = async () => {
    if (!archivo) {
      setError('Selecciona un archivo para revisar.');
      return;
    }
    if (bloqueado) return;
    setError('');
    setCargando(true);
    try {
      const clave = claveDeCarga();
      const resultado = await api.validar(
        { archivo, referencia, periodo, tipo, ...(serieId ? { serieId } : {}), clave },
        sesion,
      );
      claveEnvio.current = null;
      guardarReferencia(resultado.serieId, referencia);
      guardarValidacion(resultado);
      navegar(`/revision/${encodeURIComponent(resultado.serieId)}?intento=${encodeURIComponent(resultado.id)}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Marco>
      <div className="cabecera-pagina">
        <div>
          <h1 className="titulo">{esCorreccion ? 'Cargar corrección' : 'Cargar planilla'}</h1>
          <p className="subtitulo">
            {esCorreccion
              ? 'El archivo será un nuevo intento de la misma planilla.'
              : 'Carga el archivo para revisar los datos de tus trabajadores.'}
          </p>
        </div>
        <Link className="enlace-accion" to={serieId ? `/revision/${encodeURIComponent(serieId)}` : '/historial'}>
          {esCorreccion ? 'Volver a la revisión' : 'Ver historial'}
        </Link>
      </div>
      <Pasos actual={1} />
      {error && <Aviso tipo="error">{error}</Aviso>}
      {cargandoSerie && <Aviso tipo="info">Cargando los datos de la planilla…</Aviso>}
      <GuiaColumnas sesion={sesion} />
      <section className="tarjeta pila" aria-label={esCorreccion ? 'Archivo corregido' : 'Nueva planilla'}>
        <div className="cabecera-pagina">
          <div>
            <h2 className="titulo-tarjeta">{empresa?.nombre ?? 'Empresa'}</h2>
            <p className="texto-secundario">RUC {empresa?.ruc ?? '—'}</p>
          </div>
          {ultimoIntento && (
            <p className="texto-pequeno">
              Último intento: {ultimoIntento.numero} · {ultimoIntento.archivo}
            </p>
          )}
        </div>
        {esCorreccion && serie && (
          <Aviso tipo="info" titulo="Corrección de la misma planilla">
            Se conservarán la empresa, el período y el tipo. Los intentos anteriores seguirán disponibles para comparar
            los cambios.
          </Aviso>
        )}
        <div className="fila-campos">
          <div className="campo">
            <label htmlFor="periodo">Período de la planilla</label>
            <select
              id="periodo"
              value={periodo}
              disabled={esCorreccion || bloqueado}
              onChange={(e) => setPeriodo(e.target.value)}
            >
              {!periodos.includes(periodo) && <option value={periodo}>{nombrePeriodo(periodo)}</option>}
              {periodos.map((p) => (
                <option key={p} value={p}>
                  {nombrePeriodo(p)}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="tipo">Tipo de planilla</label>
            <select
              id="tipo"
              value={tipo}
              disabled={esCorreccion || bloqueado}
              onChange={(e) => setTipo(e.target.value)}
            >
              <option>Regular</option>
              <option>Complementaria</option>
              {tipo === 'Corrección' && <option>Corrección</option>}
            </select>
          </div>
        </div>
        <label
          htmlFor="archivo"
          className={`zona-carga ${arrastrando ? 'arrastrando' : ''} ${archivo ? 'con-archivo' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!bloqueado) setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={soltar}
        >
          <Subir />
          {archivo ? (
            <>
              <span className="zona-titulo">{archivo.name}</span>
              <span className="texto-secundario">
                {(archivo.size / 1024).toFixed(1)} KB · <span className="enlace">Cambiar archivo</span>
              </span>
            </>
          ) : (
            <>
              <span className="zona-titulo">
                {esCorreccion ? 'Selecciona el archivo corregido' : 'Arrastra tu archivo aquí'}
              </span>
              <span className="texto-secundario">
                o <span className="enlace">selecciónalo desde tu equipo</span>
              </span>
              <span className="texto-pequeno">.xlsx o .csv · Máximo {TAMANO_MAXIMO_MB} MB</span>
            </>
          )}
          <input
            id="archivo"
            type="file"
            accept=".xlsx,.csv"
            className="sr"
            disabled={bloqueado}
            onChange={(e) => elegir(e.target.files?.[0])}
          />
        </label>
        <PrechequeoArchivo archivo={archivo} analisis={analisis} />
        <div className="cabecera-pagina">
          <p className="texto-secundario">Conserva las columnas y los rubros de la plantilla de referencia.</p>
          <div className="acciones">
            <a className="enlace-icono" href="/ejemplos/plantilla_referencia_25_columnas.xlsx" download>
              <Descargar /> Plantilla vacía · 25 columnas
            </a>
            <a className="enlace-icono" href="/ejemplos/sipe_referencia_correcta.xlsx" download>
              <Descargar /> Ejemplo largo · 200 empleados
            </a>
          </div>
        </div>
        <Aviso tipo="info">
          {esCorreccion
            ? 'Carga el archivo completo con las correcciones. Después podrás revisar las altas, las bajas y los cambios entre intentos.'
            : 'Esta carga inicia una nueva planilla. Para corregir una existente, ábrela desde el historial y usa «Cargar corrección».'}
        </Aviso>
        <div className="referencia-carga pila">
          <div>
            <div className="referencia-cabecera">
              <h2 className="titulo-tarjeta">Contrastar con una nómina de referencia</h2>
              <span className="etiqueta etiqueta-info">Opcional</span>
            </div>
            <p className="texto-secundario">
              Adjunta una nómina del mismo período para comparar documentos, presencia de trabajadores y sueldo. Una
              diferencia queda para revisar; no demuestra un error.
            </p>
          </div>
          <input
            ref={referenciaInput}
            type="file"
            accept=".xlsx,.csv"
            className="sr"
            tabIndex={-1}
            aria-hidden="true"
            disabled={bloqueado}
            onChange={(e) => elegirReferencia(e.target.files?.[0])}
          />
          {referencia ? (
            <div className="chip-referencia">
              <Documento size={18} />
              <span className="chip-nombre">{referencia.name}</span>
              <span className="chip-meta">{(referencia.size / 1024).toFixed(1)} KB</span>
              <button type="button" className="enlace-accion" disabled={bloqueado} onClick={quitarReferencia}>
                Quitar
              </button>
            </div>
          ) : (
            <div className="referencia-acciones">
              <button
                type="button"
                className="boton boton-secundario"
                disabled={bloqueado}
                onClick={() => referenciaInput.current?.click()}
              >
                Adjuntar nómina
              </button>
              <p className="texto-pequeno">Sin archivo · .xlsx o .csv · máximo {TAMANO_MAXIMO_MB} MB</p>
            </div>
          )}
          {esCorreccion && (
            <p className="texto-pequeno">
              Si adjuntaste una referencia en esta planilla durante la sesión, se recupera automáticamente. Puedes
              cambiarla o quitarla.
            </p>
          )}
        </div>
        <div className="acciones">
          <button type="button" className="boton boton-primario" onClick={validar} disabled={bloqueado || !archivo}>
            {cargando ? 'Revisando archivo…' : esCorreccion ? 'Revisar corrección' : 'Revisar planilla'}
          </button>
        </div>
      </section>
    </Marco>
  );
}
