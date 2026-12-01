import { useState } from 'react';
import { api } from '../api/client.js';
import { useSesion } from '../state/Sesion.jsx';
import { Descargar } from './Iconos.jsx';

export default function BotonArchivoOriginal({ serieId, intento, className = 'boton boton-secundario' }) {
  const { sesion } = useSesion();
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState('');
  const descargar = async () => {
    if (descargando) return;
    setError('');
    setDescargando(true);
    try {
      const { blob, nombre } = await api.archivoOriginal(serieId, intento.id, sesion);
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombre || intento.archivo || 'planilla';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setError(err.message);
    } finally {
      setDescargando(false);
    }
  };
  return (
    <div className="archivo-original">
      <button
        type="button"
        className={className}
        onClick={descargar}
        disabled={descargando}
        title={`Archivo original: ${intento.archivo}`}
      >
        <Descargar /> {descargando ? 'Preparando archivo…' : 'Descargar archivo original'}
      </button>
      {error && (
        <p className="texto-pequeno valor-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
