// Configuración por variables de entorno. Ver api/.env.example.
import { reglasActivas } from './validacion/flags.js';
const env = process.env;

export const SECRETO_DESARROLLO = 'solo-para-desarrollo-cambiar-en-staging';
export const CLAVE_DEMO_POR_DEFECTO = 'demo1234';

export const config = {
  puerto: Number(env.PORT ?? 3000),
  entorno: env.NODE_ENV ?? 'development',
  // Origen del portal permitido por CORS (coma para varios).
  origenesPermitidos: (env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
  // Si existe, se usa PostgreSQL; si no, almacenamiento en memoria.
  databaseUrl: env.DATABASE_URL ?? '',
  // Modo de autenticación (HU-07):
  //  - "local": la API emite y valida sus propios JWT firmados con JWT_SECRET (desarrollo y demo).
  //  - "oidc":  valida tokens de Keycloak u otro proveedor OAuth2 por JWKS; /auth/login queda deshabilitado.
  authModo: env.AUTH_MODE ?? 'local',
  jwtSecret: env.JWT_SECRET ?? SECRETO_DESARROLLO,
  jwtDuracion: env.JWT_TTL ?? '1h',
  demoClave: env.DEMO_PASSWORD ?? CLAVE_DEMO_POR_DEFECTO,
  oidcIssuer: env.OIDC_ISSUER ?? '',
  oidcAudience: env.OIDC_AUDIENCE ?? '',
  // Saltos de proxy de confianza para req.ip. 0: la conexión llega directa a la API.
  trustProxy: Number(env.TRUST_PROXY ?? 0),
  // Límite del archivo de planilla.
  tamanoMaximoMb: Number(env.MAX_FILE_MB ?? 5),
  // HU-14: reglas desactivadas (ids separados por comas). Ejemplo: REGLAS_DESACTIVADAS=codigo_ocupacion
  reglasDesactivadas: (env.REGLAS_DESACTIVADAS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  // HU-17: monitoreo y alertas.
  //  - METRICS_TOKEN: protege GET /metricas. Vacío: el endpoint queda deshabilitado (404).
  //  - ALERTA_*: umbrales sobre los últimos 5 minutos. ALERTA_WEBHOOK_URL es opcional (Slack/Discord).
  metricasToken: env.METRICS_TOKEN ?? '',
  alertaWebhookUrl: env.ALERTA_WEBHOOK_URL ?? '',
  alertaTasaError: Number(env.ALERTA_TASA_ERROR ?? 0.05),
  alertaLatenciaMs: Number(env.ALERTA_LATENCIA_MS ?? 2000),
  alertaMinSolicitudes: Number(env.ALERTA_MIN_SOLICITUDES ?? 20),
  nivelLog: env.LOG_LEVEL ?? 'info',
};

export function validarConfig() {
  if (!Number.isInteger(config.trustProxy) || config.trustProxy < 0)
    throw new Error('TRUST_PROXY debe ser un entero igual o mayor que 0.');
  if (!['local', 'oidc'].includes(config.authModo)) throw new Error('AUTH_MODE debe ser local u oidc.');
  if (config.entorno === 'production' && config.authModo === 'local')
    throw new Error('El acceso local de demostración está deshabilitado en producción; configura OIDC.');
  if (
    config.authModo === 'local' &&
    config.entorno !== 'development' &&
    (config.jwtSecret === SECRETO_DESARROLLO || config.demoClave === CLAVE_DEMO_POR_DEFECTO)
  )
    throw new Error('Define JWT_SECRET y DEMO_PASSWORD fuera de un entorno de desarrollo.');
  reglasActivas(config.reglasDesactivadas); // falla si hay un id desconocido
  if (config.authModo === 'oidc' && (!config.oidcIssuer || !config.oidcAudience)) {
    throw new Error('AUTH_MODE=oidc requiere OIDC_ISSUER y OIDC_AUDIENCE.');
  }
}
