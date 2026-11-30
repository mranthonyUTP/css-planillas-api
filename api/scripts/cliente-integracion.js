// Cliente de integración de ejemplo (HU-29). Inicia sesión, carga una planilla y
// resume el resultado. Uso:
//   API_URL=http://localhost:3000 RUC=... USUARIO=... CLAVE=... \
//   ARCHIVO=./planilla.csv PERIODO=2026-11 node scripts/cliente-integracion.js
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

const { API_URL = 'http://localhost:3000', RUC, USUARIO, CLAVE, ARCHIVO, PERIODO, TIPO = 'Regular', REFERENCIA } = process.env;
const faltantes = Object.entries({ RUC, USUARIO, CLAVE, ARCHIVO, PERIODO }).filter(([, valor]) => !valor).map(([nombre]) => nombre);

if (faltantes.length) {
  console.error(`Faltan variables de entorno: ${faltantes.join(', ')}.`);
  console.error('Ejemplo: API_URL=http://localhost:3000 RUC=155123456-2-2020 USUARIO=ana.contabilidad CLAVE=*** ARCHIVO=planilla.csv PERIODO=2026-11 node scripts/cliente-integracion.js');
  process.exit(2);
}

async function solicitar(ruta, opciones = {}) {
  const respuesta = await fetch(`${API_URL}${ruta}`, opciones);
  const tipo = respuesta.headers.get('content-type') ?? '';
  const cuerpo = tipo.includes('application/json') ? await respuesta.json() : await respuesta.text();
  if (!respuesta.ok) throw new Error(`${respuesta.status} · ${cuerpo.mensaje ?? cuerpo}`);
  return cuerpo;
}

try {
  const sesion = await solicitar('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ruc: RUC, usuario: USUARIO, clave: CLAVE }),
  });

  const formulario = new FormData();
  formulario.append('archivo', new Blob([await readFile(ARCHIVO)]), basename(ARCHIVO));
  formulario.append('periodo', PERIODO);
  formulario.append('tipo', TIPO);
  if (REFERENCIA) formulario.append('referencia', new Blob([await readFile(REFERENCIA)]), basename(REFERENCIA));

  const intento = await solicitar('/planillas/validar', {
    method: 'POST',
    headers: { Authorization: `Bearer ${sesion.token}` },
    body: formulario,
  });

  console.log(JSON.stringify({
    empresa: sesion.empresa?.nombre ?? RUC,
    serieId: intento.serieId,
    intento: intento.numero,
    archivo: intento.archivo,
    formato: intento.formato,
    periodo: intento.periodo,
    filas: intento.filas,
    trabajadores: intento.trabajadores?.length ?? 0,
    totalSalarios: intento.totalSalarios,
    valida: intento.valida,
    errores: intento.errores?.length ?? 0,
  }, null, 2));

  if (!intento.valida) {
    for (const error of intento.errores ?? []) {
      console.error(`Fila ${error.fila} · ${error.campo}: ${error.problema}`);
    }
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`No se pudo completar la integración: ${error.message}`);
  process.exitCode = 1;
}
