import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Marco from '../components/Marco.jsx';
import Aviso from '../components/Aviso.jsx';
import { Candado } from '../components/Iconos.jsx';
import { api, modoSimulado } from '../api/client.js';
import { useSesion } from '../state/Sesion.jsx';

const FORMATO_RUC = /^\d{2,12}-\d{1,3}-\d{2,6}$/;
const AYUDA_RUC = 'Escríbelo con guiones, como 155123456-2-2020.';

export default function Ingresar() {
  const { iniciar, sesionExpirada } = useSesion();
  const navegar = useNavigate();
  const [datos, setDatos] = useState({ ruc: '', usuario: '', clave: '' });
  const [error, setError] = useState('');
  const [errorRuc, setErrorRuc] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mostrarClave, setMostrarClave] = useState(false);

  const cambiar = (e) => {
    if (e.target.name === 'ruc') setErrorRuc('');
    setDatos({ ...datos, [e.target.name]: e.target.value });
  };

  const revisarRuc = () => {
    const ruc = datos.ruc.trim();
    setErrorRuc(ruc && !FORMATO_RUC.test(ruc) ? `El RUC no tiene el formato esperado. ${AYUDA_RUC}` : '');
    return !ruc || FORMATO_RUC.test(ruc);
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    if (!revisarRuc()) return;
    setCargando(true);
    try {
      const sesion = await api.ingresar(datos);
      iniciar(sesion);
      navegar(sesion.rol === 'OPERADOR' ? '/bandeja' : '/cargar');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Marco conNavegacion={false}>
      <div className="ingreso">
        <section className="ingreso-intro">
          <p className="ingreso-antetitulo">Cada dato cuenta</p>
          <h1 className="titulo-grande">
            Una planilla clara.
            <br />
            Corrige desde el origen.
          </h1>
          <p className="lead">Revisa el formato, contrasta los sueldos con tu referencia y conserva cada intento.</p>
          <ol className="lista-pasos">
            <li>
              <span>1</span>
              <div>
                <strong>Prepara y corrige</strong>
                <p>El empleador carga el archivo y revisa los datos de cada trabajador.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Contrasta con tu referencia</strong>
                <p>Identifica diferencias de presencia y sueldo que debes revisar en tu nómina.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Corrige y vuelve a comprobar</strong>
                <p>Envía otro intento de la misma planilla sin perder los anteriores.</p>
              </div>
            </li>
          </ol>
        </section>

        <section className="tarjeta ingreso-formulario" aria-labelledby="titulo-ingreso">
          <span className="ingreso-simbolo" aria-hidden="true">
            <Candado />
          </span>
          <h2 id="titulo-ingreso">Bienvenido de nuevo</h2>
          <p className="texto-secundario">Ingresa para continuar con tus planillas.</p>
          {sesionExpirada && (
            <Aviso tipo="info">Tu sesión expiró o ya no es válida. Ingresa de nuevo para continuar.</Aviso>
          )}
          {error && <Aviso tipo="error">{error}</Aviso>}
          <form onSubmit={enviar} className="formulario">
            <div className="campo">
              <label htmlFor="ruc">RUC de la empresa</label>
              <input
                id="ruc"
                name="ruc"
                value={datos.ruc}
                onChange={cambiar}
                onBlur={revisarRuc}
                placeholder="Ej. 155123456-2-2020"
                autoComplete="organization"
                aria-invalid={errorRuc ? 'true' : undefined}
                aria-describedby={errorRuc ? 'ruc-error ruc-ayuda' : 'ruc-ayuda'}
                required
              />
              {errorRuc && (
                <p id="ruc-error" className="mensaje-error" role="alert">
                  {errorRuc}
                </p>
              )}
              <p id="ruc-ayuda" className="texto-pequeno">
                Revisamos solo el formato; no se verifica ante la DGI. Puedes consultar el{' '}
                <a href="https://dgi.mef.gob.pa/Dv.php" target="_blank" rel="noreferrer">
                  dígito verificador
                </a>{' '}
                o el{' '}
                <a href="https://dgi.mef.gob.pa/CCIC/ListadoCC.php" target="_blank" rel="noreferrer">
                  cumplimiento tributario
                </a>{' '}
                en la DGI.
              </p>
            </div>
            <div className="campo">
              <label htmlFor="usuario">Usuario</label>
              <input
                id="usuario"
                name="usuario"
                value={datos.usuario}
                onChange={cambiar}
                autoComplete="username"
                required
              />
            </div>
            <div className="campo">
              <label htmlFor="clave">Contraseña</label>
              <div className="ingreso-clave">
                <input
                  id="clave"
                  name="clave"
                  type={mostrarClave ? 'text' : 'password'}
                  value={datos.clave}
                  onChange={cambiar}
                  autoComplete="current-password"
                  disabled={cargando}
                  required
                />
                <button
                  type="button"
                  aria-label={mostrarClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={mostrarClave}
                  disabled={cargando}
                  onClick={() => setMostrarClave((v) => !v)}
                >
                  {mostrarClave ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>
            <button type="submit" className="boton boton-primario boton-bloque" disabled={cargando}>
              {cargando ? 'Ingresando…' : 'Ingresar al portal →'}
            </button>
          </form>
          <div className="nota-segura">
            <Candado />
            <span>Tus planillas están vinculadas a la empresa de tu cuenta.</span>
          </div>
          {modoSimulado && (
            <p className="texto-pequeno">
              Prototipo con datos simulados en el navegador. No comunica con la CSS ni representa un acceso productivo.
            </p>
          )}
        </section>
      </div>
    </Marco>
  );
}
