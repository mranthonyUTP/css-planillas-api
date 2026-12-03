import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import Marco from '../components/Marco.jsx';
import Pasos from '../components/Pasos.jsx';
import Aviso from '../components/Aviso.jsx';
import Contraste from '../components/Contraste.jsx';
import ComparacionPeriodo from '../components/ComparacionPeriodo.jsx';
import BotonArchivoOriginal from '../components/BotonArchivoOriginal.jsx';
import { Alerta, Check, Descargar, Subir } from '../components/Iconos.jsx';
import { api, escucharCambiosPlanillas } from '../api/client.js';
import { useSesion } from '../state/Sesion.jsx';
import { balboas, balboasDeduccion, conteo, escaparCsv, fechaHora, nombrePeriodo } from '../formato.js';
import { RUBROS, calcularCuotasPlanilla, calcularCuotasTrabajador } from '../../../shared/planillas.js';
import { revisionDeIntento } from '../../../shared/revision-operador.js';
import { construirCsvSipe, nombreArchivoSipe } from '../exportar.js';

const erroresDe = (trabajador, intento) =>
  trabajador.errores ?? intento.errores.filter((e) => e.fila === trabajador.fila);
const texto = (v) => (v === '' || v == null ? '(vacío)' : String(v));
const buscarTexto = (v) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const dineroOTexto = (v) => (balboas(v) === '—' ? texto(v) : balboas(v));
const TAMANO_PAGINA = 50;
function Flecha() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}
function ErrorDetalle({ error }) {
  return (
    <div className="observacion-campo">
      <strong>
        {error.campo} · Fila {error.fila}
      </strong>
      <p>
        Valor recibido: <code>{texto(error.valor)}</code>
      </p>
      <p>{error.problema}</p>
      <p>{error.solucion}</p>
    </div>
  );
}

function descargarReporte(intento) {
  const columnas = ['fila', 'campo', 'valor', 'problema', 'solucion'];
  const contenido = [
    'sep=,',
    columnas.join(','),
    ...intento.errores.map((e) => columnas.map((c) => escaparCsv(e[c])).join(',')),
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `reporte_intento_${intento.numero}_${intento.archivo.replace(/\.[^.]+$/, '')}.csv`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function descargarLiquidacionCsv(intento, trabajadores) {
  const columnas = [
    'fila',
    'documento',
    'nombre_completo',
    'base_cotizable',
    'ss_empleado_9_75',
    'se_empleado_1_25',
    'isr_declarado',
    'salario_neto_estimado',
    'ss_patronal',
    'se_patronal_1_50',
    'riesgos_prof_1_50',
    'total_cuotas_css',
  ];
  const filas = trabajadores.map((t) => {
    const c = calcularCuotasTrabajador(t, { periodo: intento.periodo });
    return [
      t.fila,
      t.documento,
      t.nombreCompleto,
      c.baseCotizable.toFixed(2),
      c.ssEmpleado.toFixed(2),
      c.seEmpleado.toFixed(2),
      c.isrDeclarado.toFixed(2),
      c.salarioNetoEstimado.toFixed(2),
      c.ssPatronal.toFixed(2),
      c.sePatronal.toFixed(2),
      c.riesgosProfesionales.toFixed(2),
      c.totalCss.toFixed(2),
    ]
      .map(escaparCsv)
      .join(',');
  });
  const contenido = ['sep=,', columnas.join(','), ...filas].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `liquidacion_css_intento_${intento.numero}_${intento.archivo.replace(/\.[^.]+$/, '')}.csv`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function descargarArchivoSipe(intento, trabajadores) {
  const contenido = construirCsvSipe(trabajadores);
  const url = URL.createObjectURL(new Blob(['\ufeff' + contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivoSipe(intento);
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function CuotasTrabajadorDetalle({ trabajador, periodo }) {
  const c = calcularCuotasTrabajador(trabajador, { periodo });
  if (c.baseCotizable <= 0 && c.gastoRepresentacion <= 0) return null;
  return (
    <div className="tarjeta" style={{ marginTop: 14, padding: '14px 16px', background: 'var(--superficie)' }}>
      <h3 style={{ fontSize: 14, color: 'var(--azul-marino)', marginBottom: 8 }}>
        Desglose referencial de retenciones y aportes CSS (Ley 462)
      </h3>
      <div className="rubros-grid">
        <div className="rubro">
          <div className="rubro-linea">
            <span className="rubro-nombre">Base cotizable CSS</span>
            <span className="rubro-valor mono">{balboas(c.baseCotizable)}</span>
          </div>
        </div>
        <div className="rubro">
          <div className="rubro-linea">
            <span className="rubro-nombre">SS Empleado (9.75 %)</span>
            <span className="rubro-valor mono">{balboasDeduccion(c.ssEmpleado)}</span>
          </div>
        </div>
        <div className="rubro">
          <div className="rubro-linea">
            <span className="rubro-nombre">Seguro Educativo Emp. (1.25 %)</span>
            <span className="rubro-valor mono">{balboasDeduccion(c.seEmpleado)}</span>
          </div>
        </div>
        <div className="rubro">
          <div className="rubro-linea">
            <span className="rubro-nombre">ISR declarado</span>
            <span className="rubro-valor mono">{balboasDeduccion(c.isrDeclarado)}</span>
          </div>
        </div>
        <div className="rubro">
          <div className="rubro-linea">
            <span className="rubro-nombre">
              <strong>Salario neto estimado</strong>
            </span>
            <span className="rubro-valor mono">
              <strong>{balboas(c.salarioNetoEstimado)}</strong>
            </span>
          </div>
        </div>
        <div className="rubro">
          <div className="rubro-linea">
            <span className="rubro-nombre">Aporte Patronal CSS (SS + SE + RP)</span>
            <span className="rubro-valor mono">{balboas(c.totalPatronal)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function RubrosArchivo({ trabajador, errores }) {
  const rubros = RUBROS.map((r) => {
    const valor = trabajador.rubros?.[r.id] ?? (r.id === 'sueldo' ? trabajador.sueldo : '');
    const observaciones = errores.filter(
      (e) =>
        e.campoId === r.id ||
        buscarTexto(e.campo) === buscarTexto(r.nombre) ||
        (r.id === 'sueldo' && (e.campoId === 'salario' || buscarTexto(e.campo) === 'salario devengado')),
    );
    return { ...r, valor, observaciones };
  }).filter((r) => (r.valor != null && String(r.valor).trim() !== '') || r.observaciones.length);
  const enCero = (r) => r.id !== 'sueldo' && !r.observaciones.length && Number(r.valor) === 0;
  const principales = rubros.filter((r) => !enCero(r));
  const ceros = rubros.filter(enCero);
  const dibujar = (r) => (
    <div className={`rubro ${r.observaciones.length ? 'rubro-con-error' : ''}`} key={r.id}>
      <div className="rubro-linea">
        <span className="rubro-nombre">{r.nombre}</span>
        <span className="rubro-valor mono">{dineroOTexto(r.valor)}</span>
      </div>
      {r.observaciones.length > 0 && (
        <p className="error-contextual">
          <Alerta size={14} />
          <span>{r.observaciones.map((e) => e.problema).join(' ')}</span>
        </p>
      )}
    </div>
  );
  return (
    <div className="rubros-archivo">
      <div className="rubros-grid">{principales.map(dibujar)}</div>
      {ceros.length > 0 && (
        <details className="rubros-ceros">
          <summary>Ver {ceros.length} rubros en cero del archivo</summary>
          <div className="rubros-grid">{ceros.map(dibujar)}</div>
        </details>
      )}
      {!rubros.length && <p className="texto-pequeno">Este registro no incluye valores en los rubros.</p>}
    </div>
  );
}

export default function Resultado() {
  const { serieId: parametroSerie } = useParams();
  const [parametros] = useSearchParams();
  const { sesion, validacion, empresaActiva, seleccionarEmpresa } = useSesion();
  const serieId = parametroSerie ?? validacion?.serieId;
  const intentoId = parametros.get('intento') ?? (!parametroSerie ? validacion?.id : null);
  const [serie, setSerie] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [pagina, setPagina] = useState(1);
  const [abiertos, setAbiertos] = useState(new Set());
  const [revision, setRevision] = useState(0);
  const [comparacion, setComparacion] = useState(null);
  const [errorComparacion, setErrorComparacion] = useState('');
  const serieCargada = useRef(null);
  const solicitudActual = useRef(0);
  useEffect(() => {
    if (!serieId) {
      setCargando(false);
      return;
    }
    let vigente = true;
    const solicitud = ++solicitudActual.current;
    if (serieCargada.current !== serieId) {
      setCargando(true);
      setSerie(null);
      serieCargada.current = serieId;
    }
    setError('');
    api
      .detalleSerie(serieId, sesion)
      .then((datos) => {
        if (vigente && solicitud === solicitudActual.current) {
          setSerie(datos);
          if (datos.empresaRuc !== empresaActiva?.ruc) seleccionarEmpresa(datos.empresaRuc);
        }
      })
      .catch((err) => {
        if (vigente && solicitud === solicitudActual.current) {
          setError(err.message);
          if ([403, 404].includes(err.estado)) setSerie(null);
        }
      })
      .finally(() => {
        if (vigente && solicitud === solicitudActual.current) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [serieId, sesion, revision]);
  useEffect(() => escucharCambiosPlanillas(() => setRevision((v) => v + 1), { locales: false }), []);
  useEffect(() => {
    if (!serie) return undefined;
    const elegido = serie.intentos.find((i) => i.id === (intentoId ?? serie.ultimoIntentoId));
    if (!elegido || elegido.id !== serie.ultimoIntentoId) {
      setComparacion(null);
      setErrorComparacion('');
      return undefined;
    }
    let vigente = true;
    setComparacion(null);
    setErrorComparacion('');
    api
      .periodoAnterior(serie.id, sesion)
      .then((datos) => {
        if (vigente) setComparacion(datos);
      })
      .catch((err) => {
        if (vigente) setErrorComparacion(err.message);
      });
    return () => {
      vigente = false;
    };
  }, [serie, intentoId, sesion, revision]);
  useEffect(() => {
    setPagina(1);
  }, [filtro, busqueda, serieId, intentoId]);
  useEffect(() => {
    const elegido = serie?.intentos.find((i) => i.id === (intentoId ?? serie.ultimoIntentoId));
    const primera = elegido?.trabajadores?.find((t) => erroresDe(t, elegido).length);
    setAbiertos(new Set(primera ? [primera.fila] : []));
    setFiltro(primera ? 'errores' : 'todos');
    setBusqueda('');
  }, [serieId, intentoId, serie?.ultimoIntentoId]);
  if (!serieId) return <Navigate to={'/cargar'} replace />;
  if (cargando)
    return (
      <Marco>
        <p role="status">Cargando la revisión de la planilla…</p>
      </Marco>
    );
  if (!serie)
    return (
      <Marco>
        <Aviso tipo="error">{error || 'No encontramos esta planilla.'}</Aviso>
        <Link to="/historial" className="enlace-accion">
          {sesion.rol === 'OPERADOR' ? 'Volver a planillas enviadas' : 'Volver al historial'}
        </Link>
      </Marco>
    );
  const intento = serie.intentos.find((i) => i.id === (intentoId ?? serie.ultimoIntentoId));
  if (!intento)
    return (
      <Marco>
        <Aviso tipo="error">Este intento no pertenece a la planilla seleccionada.</Aviso>
        <Link className="enlace-accion" to={`/revision/${serie.id}`}>
          Ver intento actual
        </Link>
      </Marco>
    );
  const actual = intento.id === serie.ultimoIntentoId;
  const revisionInterna = serie.revisionInterna;
  const estadoRevision = ['PENDIENTE', 'AUTORIZADA', 'DEVUELTA'].includes(revisionInterna?.estado)
    ? revisionInterna.estado
    : '';
  const revisionIntento = revisionDeIntento({ eventos: serie.revisionesInternas }, intento.id);
  const accionResumen =
    sesion.rol !== 'OPERADOR'
      ? 'Finalizar revisión'
      : actual && revisionIntento.estado === 'PENDIENTE'
        ? 'Ir al resumen y decidir'
        : 'Ver resumen';
  const estructuraValida = intento.estructuraValida !== false;
  const trabajadores = estructuraValida ? (intento.trabajadores ?? []) : [];
  const cuotasPlanilla = estructuraValida ? calcularCuotasPlanilla(trabajadores, { periodo: intento.periodo }) : null;
  const conError = trabajadores.filter((t) => erroresDe(t, intento).length).length;
  const erroresGenerales = intento.errores.filter((e) => !trabajadores.some((t) => t.fila === e.fila));
  const tituloComparacion = comparacion?.disponible
    ? `Frente a ${nombrePeriodo(comparacion.referencia.periodo)}`
    : 'Frente al período anterior';
  const resumenComparacion = (() => {
    if (!actual) return { valor: '—', detalle: 'Solo el intento actual compara con el período anterior.' };
    if (errorComparacion) return { valor: 'No disponible', detalle: errorComparacion };
    if (!comparacion) return { valor: 'Comparando…', detalle: 'Buscando la planilla del período anterior.' };
    if (!comparacion.disponible) return { valor: 'Sin planilla anterior', detalle: comparacion.motivo };
    if (!comparacion.comparable)
      return { valor: 'No comparable', detalle: 'Corrige los conflictos antes de comparar.' };
    const total = comparacion.cambios.length + comparacion.altas.length + comparacion.bajas.length;
    return {
      valor: total
        ? `${comparacion.cambios.length} cambios · ${comparacion.altas.length} altas · ${comparacion.bajas.length} bajas`
        : 'Sin diferencias',
      detalle: comparacion.referencia.archivo,
    };
  })();
  const contraste = intento.contraste;
  const resumenContraste = (() => {
    if (!contraste || contraste.estado === 'no_realizado') {
      return { valor: 'Sin referencia', detalle: 'Adjunta una nómina al cargar la planilla.' };
    }
    if (contraste.estado !== 'realizado') {
      return { valor: 'No comparable', detalle: 'Corrige los conflictos antes de comparar.' };
    }
    const n = contraste.diferencias?.length ?? 0;
    return {
      valor: n ? `${n} ${n === 1 ? 'diferencia' : 'diferencias'}` : 'Sin diferencias',
      detalle: contraste.referencia?.archivo ?? '',
    };
  })();
  const visibles = trabajadores.filter((t) => {
    const tieneError = erroresDe(t, intento).length > 0;
    return (
      (filtro === 'todos' || (filtro === 'errores' ? tieneError : !tieneError)) &&
      buscarTexto(`${t.nombreCompleto} ${t.documento} ${t.seguroSocial} ${t.fila}`).includes(buscarTexto(busqueda))
    );
  });
  const alternar = (fila) =>
    setAbiertos((antes) => {
      const nuevo = new Set(antes);
      nuevo.has(fila) ? nuevo.delete(fila) : nuevo.add(fila);
      return nuevo;
    });
  const totalPaginas = Math.max(1, Math.ceil(visibles.length / TAMANO_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const paginaTrabajadores = visibles.slice((paginaActual - 1) * TAMANO_PAGINA, paginaActual * TAMANO_PAGINA);
  return (
    <Marco>
      <div className="revision-despejada">
        <nav className="migas" aria-label="Ubicación">
          <Link className="enlace-accion" to={sesion.rol === 'OPERADOR' ? '/bandeja' : '/historial'}>
            {sesion.rol === 'OPERADOR' ? 'Planillas enviadas' : 'Mis planillas'}
          </Link>
          <span aria-hidden="true">/</span>
          <span>Revisión · Intento {intento.numero}</span>
        </nav>
        <div className="cabecera-pagina">
          <div>
            <h1 className="titulo">Revisión de planilla</h1>
            <p className="subtitulo">
              {intento.archivo} · {nombrePeriodo(intento.periodo)} · {intento.tipo} · Intento {intento.numero}
            </p>
          </div>
          <div className="acciones" style={{ marginTop: 0 }}>
            <BotonArchivoOriginal serieId={serie.id} intento={intento} />
            <Link className="enlace-accion" to={`/historial/${serie.id}`}>
              Ver intentos y cambios
            </Link>
            {sesion.rol === 'OPERADOR' && (
              <Link className="enlace-accion" to={`/bitacora?serie=${encodeURIComponent(serie.id)}`}>
                Ver bitácora
              </Link>
            )}
          </div>
        </div>
        {actual && sesion.rol !== 'OPERADOR' && <Pasos actual={2} />}
        {!actual && (
          <Aviso tipo="info" titulo="Estás consultando un intento anterior">
            Su contenido se conserva para comparar.{' '}
            <Link className="enlace-accion" to={`/revision/${serie.id}`}>
              Abrir intento actual
            </Link>
            .
          </Aviso>
        )}
        {actual && estadoRevision && (
          <Aviso
            tipo={estadoRevision === 'AUTORIZADA' ? 'exito' : estadoRevision === 'DEVUELTA' ? 'error' : 'info'}
            titulo={
              estadoRevision === 'AUTORIZADA'
                ? 'Autorizada internamente'
                : estadoRevision === 'DEVUELTA'
                  ? 'Devuelta para corregir'
                  : sesion.rol === 'OPERADOR'
                    ? 'Pendiente de tu decisión'
                    : 'Pendiente de la decisión del operador'
            }
          >
            {estadoRevision === 'PENDIENTE'
              ? sesion.rol === 'OPERADOR'
                ? 'Revisa el archivo y los trabajadores; cuando termines, decide desde el resumen.'
                : 'La planilla ya fue enviada al operador y espera su revisión interna.'
              : `${revisionInterna.usuario ?? 'El operador'} · ${fechaHora(revisionInterna.fecha)}.`}
            {estadoRevision === 'DEVUELTA' && revisionInterna.motivo ? ` Motivo: ${revisionInterna.motivo}` : ''}
          </Aviso>
        )}
        <div className="revision-tarjetas">
          <section className="tarjeta revision-tarjeta" aria-labelledby="tarjeta-formato">
            <h2 id="tarjeta-formato" className="revision-tarjeta-titulo">
              Formato
            </h2>
            <strong
              className={`revision-tarjeta-valor ${estructuraValida && !intento.valida ? 'valor-observado' : ''}`}
            >
              {!estructuraValida
                ? 'Sin evaluar'
                : intento.valida
                  ? 'Sin observaciones'
                  : `${intento.errores.length} ${intento.errores.length === 1 ? 'observación' : 'observaciones'}`}
            </strong>
            <p className="texto-pequeno">
              {!estructuraValida
                ? 'Revisa los encabezados del archivo antes de verificar los trabajadores.'
                : intento.valida
                  ? `${conteo(intento.filas)} trabajadores cumplen las 25 columnas.`
                  : `${conteo(conError)} ${conError === 1 ? 'trabajador' : 'trabajadores'} con datos por corregir en el archivo.`}
            </p>
          </section>
          <section className="tarjeta revision-tarjeta" aria-labelledby="tarjeta-anterior">
            <h2 id="tarjeta-anterior" className="revision-tarjeta-titulo">
              {tituloComparacion}
            </h2>
            <strong className="revision-tarjeta-valor">{resumenComparacion.valor}</strong>
            <p className="texto-pequeno">{resumenComparacion.detalle}</p>
          </section>
          <section className="tarjeta revision-tarjeta" aria-labelledby="tarjeta-referencia">
            <h2 id="tarjeta-referencia" className="revision-tarjeta-titulo">
              Contraste con la nómina de referencia
            </h2>
            <strong className="revision-tarjeta-valor">{resumenContraste.valor}</strong>
            <p className="texto-pequeno">{resumenContraste.detalle}</p>
          </section>
        </div>
        <section className="tarjeta sin-relleno revision-panel" aria-labelledby="titulo-trabajadores">
          <div className="trabajadores-barra">
            <h2 id="titulo-trabajadores" className="titulo-tarjeta">
              Trabajadores
            </h2>
            {estructuraValida && (
              <>
                <div className="filtros-trabajadores" aria-label="Filtrar trabajadores por resultado">
                  {[
                    ['errores', 'Para revisar', conteo(conError)],
                    ['todos', 'Todos', conteo(trabajadores.length)],
                    ['correctos', 'Sin observaciones', conteo(trabajadores.length - conError)],
                  ].map(([v, label, n]) => (
                    <button
                      type="button"
                      key={v}
                      className={`filtro-trabajadores ${filtro === v ? 'seleccionado' : ''}`}
                      aria-pressed={filtro === v}
                      onClick={() => setFiltro(v)}
                    >
                      {label} <span>{n}</span>
                    </button>
                  ))}
                </div>
                <div className="campo busqueda-trabajador">
                  <label htmlFor="buscar-trabajador" className="sr">
                    Buscar por nombre, documento, seguro social o fila
                  </label>
                  <input
                    id="buscar-trabajador"
                    type="search"
                    placeholder="Buscar trabajador"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
          {erroresGenerales.length > 0 && (
            <div className="errores-generales">
              {erroresGenerales.map((e, i) => (
                <Aviso tipo="error" key={i}>
                  <ErrorDetalle error={e} />
                </Aviso>
              ))}
            </div>
          )}
          {estructuraValida ? (
            <div className="tabla-contenedor" role="region" aria-label="Registros de trabajadores" tabIndex={0}>
              <table className="tabla tabla-trabajadores">
                <caption className="sr">
                  Trabajadores del intento {intento.numero}. Expande una fila para consultar sus rubros, retenciones CSS
                  y observaciones.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Fila</th>
                    <th scope="col">Trabajador</th>
                    <th scope="col" className="alinear-derecha">
                      Sueldo
                    </th>
                    <th scope="col" className="alinear-derecha">
                      Cuota Emp.
                    </th>
                    <th scope="col" className="alinear-derecha">
                      Neto est.
                    </th>
                    <th scope="col">Resultado</th>
                    <th scope="col">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {paginaTrabajadores.map((t) => {
                    const errores = erroresDe(t, intento);
                    const abierto = abiertos.has(t.fila);
                    const detalleId = `rubros-${intento.id}-${t.fila}`;
                    const cuotas = calcularCuotasTrabajador(t, { periodo: intento.periodo });
                    return (
                      <Fragment key={`${t.clave}-${t.fila}`}>
                        <tr>
                          <td className="mono">{t.fila}</td>
                          <td>
                            <div className="trabajador-nombre">{t.nombreCompleto || '(Sin nombre)'}</div>
                            <div className="trabajador-identidad">
                              {t.tipoDocumento ? `${t.tipoDocumento} · ` : ''}
                              {t.documento || 'Sin documento'}
                            </div>
                          </td>
                          <td className="mono alinear-derecha sin-salto" data-etiqueta="Sueldo">
                            {dineroOTexto(t.sueldo)}
                          </td>
                          <td className="mono alinear-derecha sin-salto" data-etiqueta="Cuota empleado">
                            {cuotas.baseCotizable > 0 ? balboas(cuotas.totalEmpleado) : '—'}
                          </td>
                          <td className="mono alinear-derecha sin-salto" data-etiqueta="Neto estimado">
                            {cuotas.baseCotizable > 0 ? balboas(cuotas.salarioNetoEstimado) : '—'}
                          </td>
                          <td>
                            <span
                              className={`resultado-trabajador ${errores.length ? 'resultado-error' : 'resultado-correcto'}`}
                            >
                              {errores.length ? <Alerta size={17} /> : <Check size={17} />}
                              <span>
                                {errores.length
                                  ? `${errores.length} ${errores.length === 1 ? 'observación' : 'observaciones'}`
                                  : 'Sin observaciones'}
                              </span>
                            </span>
                          </td>
                          <td>
                            <button
                              className="boton-fila"
                              type="button"
                              aria-label={`${abierto ? 'Ocultar' : 'Ver'} detalle de ${t.nombreCompleto || `fila ${t.fila}`}`}
                              aria-expanded={abierto}
                              aria-controls={abierto ? detalleId : undefined}
                              onClick={() => alternar(t.fila)}
                            >
                              <span>{abierto ? 'Ocultar' : 'Ver detalle'}</span>
                              <Flecha />
                            </button>
                          </td>
                        </tr>
                        {abierto && (
                          <tr className="fila-detalle">
                            <td colSpan={7}>
                              <div id={detalleId} className="trabajador-detalle">
                                {errores.length > 0 && (
                                  <div className="bandas-observacion">
                                    {errores.map((e, i) => (
                                      <div className="banda-observacion" key={i}>
                                        <Alerta size={18} />
                                        <div>
                                          <strong>
                                            {e.campo} · Fila {e.fila}
                                          </strong>
                                          <p>
                                            Valor recibido <code>{texto(e.valor)}</code>. {e.problema}
                                          </p>
                                          <p className="banda-solucion">{e.solucion}</p>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                <div className="montos-tarjetas">
                                  <div className="monto-tarjeta">
                                    <span className="monto-rotulo">Sueldo del archivo</span>
                                    <span className="monto-cifra">{dineroOTexto(t.sueldo)}</span>
                                  </div>
                                  {cuotas.baseCotizable > 0 && (
                                    <>
                                      <div className="monto-tarjeta">
                                        <span className="monto-rotulo">Cuota del empleado</span>
                                        <span className="monto-cifra">{balboas(cuotas.totalEmpleado)}</span>
                                        <span className="monto-nota">
                                          SS {balboas(cuotas.ssEmpleado)} + SE {balboas(cuotas.seEmpleado)}
                                        </span>
                                      </div>
                                      <div className="monto-tarjeta monto-destacada">
                                        <span className="monto-rotulo">Neto estimado</span>
                                        <span className="monto-cifra">{balboas(cuotas.salarioNetoEstimado)}</span>
                                        <span className="monto-nota">Después de deducciones e ISR</span>
                                      </div>
                                    </>
                                  )}
                                </div>
                                <details className="detalle-montos">
                                  <summary>Rubros del archivo y liquidación CSS</summary>
                                  <div className="detalle-disposicion">
                                    <div>
                                      <h3 className="detalle-montos-titulo">Rubros del archivo</h3>
                                      <RubrosArchivo trabajador={t} errores={errores} />
                                    </div>
                                    <CuotasTrabajadorDetalle trabajador={t} periodo={intento.periodo} />
                                  </div>
                                </details>
                                <p className="detalle-meta">
                                  Documento {t.documento || '(vacío)'} · Seguro social {t.seguroSocial || '(vacío)'}
                                  {t.adicionales &&
                                    ` · Días laborados ${texto(t.adicionales.dias_laborados)} · Ocupación ${texto(t.adicionales.codigo_ocupacion)}`}
                                </p>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={7} className="celda-vacia">
                        No hay trabajadores con esos filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="celda-vacia">
              Sin evaluar. Revisa los encabezados del archivo antes de verificar los trabajadores.
            </div>
          )}
          <div className={`tabla-pie ${estructuraValida && totalPaginas > 1 ? 'con-paginacion' : ''}`}>
            <span role="status">
              {estructuraValida
                ? `${conteo(trabajadores.length)} registros · ${conteo(trabajadores.length - conError)} sin observaciones · ${conteo(conError)} con observaciones`
                : 'Sin evaluar: estructura del archivo pendiente de corrección.'}
              {estructuraValida && (busqueda || filtro !== 'todos') ? ` · ${visibles.length} visibles` : ''}
            </span>
            {estructuraValida && totalPaginas > 1 && (
              <nav className="paginacion" aria-label="Páginas de trabajadores">
                <button
                  type="button"
                  className="enlace-accion"
                  disabled={paginaActual === 1}
                  onClick={() => setPagina(paginaActual - 1)}
                >
                  Anterior
                </button>
                <span className="texto-pequeno" role="status">
                  Página {paginaActual} de {totalPaginas}
                </span>
                <button
                  type="button"
                  className="enlace-accion"
                  disabled={paginaActual === totalPaginas}
                  onClick={() => setPagina(paginaActual + 1)}
                >
                  Siguiente
                </button>
              </nav>
            )}
          </div>
        </section>
        <Contraste contraste={intento.contraste} />
        {actual && <ComparacionPeriodo serieId={serie.id} datos={comparacion} error={errorComparacion} />}
        {error && <Aviso tipo="error">{error}</Aviso>}
        {estructuraValida && cuotasPlanilla && (
          <p className="nota-validacion">
            Cuotas CSS (Ley 462): <strong className="mono">{balboas(cuotasPlanilla.totalCss)}</strong> · estimación
            referencial; no reemplaza el cálculo oficial. Descarga la liquidación para ver el desglose por trabajador.
          </p>
        )}
        <div className="acciones entre">
          <div className="acciones" style={{ marginTop: 0 }}>
            {intento.errores.length > 0 && (
              <button type="button" className="boton boton-secundario" onClick={() => descargarReporte(intento)}>
                <Descargar /> Observaciones CSV
              </button>
            )}
            {estructuraValida && trabajadores.length > 0 && (
              <button
                type="button"
                className="boton boton-secundario"
                onClick={() => descargarLiquidacionCsv(intento, trabajadores)}
              >
                <Descargar /> Liquidación CSS (CSV)
              </button>
            )}
            {estructuraValida && trabajadores.length > conError && (
              <button
                type="button"
                className="boton boton-secundario"
                title="Descarga los registros sin observaciones con las 25 columnas del formato SIPE."
                onClick={() => descargarArchivoSipe(intento, trabajadores)}
              >
                <Descargar /> Archivo para SIPE (CSV)
              </button>
            )}
          </div>
          <div className="acciones" style={{ marginTop: 0 }}>
            {actual && sesion.rol === 'ELABORADOR' && (
              <Link className="boton boton-secundario" to={`/cargar?serie=${serie.id}`}>
                <Subir size={19} />
                Cargar corrección
              </Link>
            )}
            {intento.valida ? (
              <Link
                className="boton boton-primario"
                to={`/revision/${encodeURIComponent(serie.id)}/resumen?intento=${encodeURIComponent(intento.id)}`}
              >
                {accionResumen}
              </Link>
            ) : (
              <button className="boton boton-primario" type="button" disabled aria-describedby="bloqueo-resumen">
                {accionResumen}
              </button>
            )}
          </div>
        </div>
        {!intento.valida && (
          <p id="bloqueo-resumen" className="error-contextual">
            Corrige las observaciones de formato antes de continuar al resumen.
          </p>
        )}
        <p className="nota-validacion">
          Corrige en el archivo de origen. El nuevo intento conserva los anteriores y permite comparar qué cambió.
        </p>
      </div>
    </Marco>
  );
}
