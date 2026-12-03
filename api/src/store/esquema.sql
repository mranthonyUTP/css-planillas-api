-- Esquema de PostgreSQL. Se aplica al iniciar la API (idempotente).

CREATE TABLE IF NOT EXISTS validaciones (
  id              uuid PRIMARY KEY,
  empresa_ruc     text        NOT NULL,
  usuario         text        NOT NULL,
  archivo         text        NOT NULL,
  periodo         char(7)     NOT NULL,
  tipo            text        NOT NULL,
  filas           integer     NOT NULL,
  filas_con_error integer     NOT NULL,
  total_salarios  numeric(14,2) NOT NULL,
  errores         jsonb       NOT NULL,
  valida          boolean     NOT NULL,
  validada_en     timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS confirmaciones_seq;

-- HU-08: la misma clave de idempotencia de la misma empresa nunca crea dos envíos,
-- y una validación solo puede enviarse una vez.
CREATE TABLE IF NOT EXISTS envios (
  id               uuid PRIMARY KEY,
  empresa_ruc      text        NOT NULL,
  idempotency_key  text        NOT NULL,
  validacion_id    uuid        NOT NULL REFERENCES validaciones(id),
  confirmacion     text        NOT NULL UNIQUE,
  enviado_por      text        NOT NULL,
  enviado_en       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_ruc, idempotency_key),
  UNIQUE (validacion_id)
);

-- HU-11: log de auditoría de cada carga.
CREATE TABLE IF NOT EXISTS cargas (
  id            uuid PRIMARY KEY,
  empresa_ruc   text        NOT NULL,
  usuario       text        NOT NULL,
  fecha         timestamptz NOT NULL DEFAULT now(),
  periodo       char(7)     NOT NULL,
  archivo       text        NOT NULL,
  tipo          text        NOT NULL,
  resultado     text        NOT NULL,
  confirmacion  text
);

CREATE INDEX IF NOT EXISTS cargas_empresa_fecha ON cargas (empresa_ruc, fecha DESC);

-- Las planillas conservan sus intentos y registros de carga.
CREATE TABLE IF NOT EXISTS planilla_series (
  id uuid PRIMARY KEY,
  empresa_ruc text NOT NULL,
  estado text NOT NULL,
  creada_en timestamptz NOT NULL,
  actualizada_en timestamptz NOT NULL,
  snapshot jsonb NOT NULL
);

-- Permite resultados automáticos también en instalaciones anteriores.
ALTER TABLE planilla_series DROP CONSTRAINT IF EXISTS planilla_series_estado_check;

CREATE TABLE IF NOT EXISTS planilla_intentos (
  id uuid PRIMARY KEY,
  serie_id uuid NOT NULL REFERENCES planilla_series(id),
  numero integer NOT NULL CHECK (numero > 0),
  snapshot jsonb NOT NULL,
  UNIQUE (serie_id, numero),
  UNIQUE (serie_id, id)
);

CREATE TABLE IF NOT EXISTS planilla_eventos (
  id uuid PRIMARY KEY,
  serie_id uuid NOT NULL REFERENCES planilla_series(id),
  intento_id uuid NOT NULL,
  numero integer NOT NULL CHECK (numero > 0),
  fecha timestamptz NOT NULL,
  clave text,
  snapshot jsonb NOT NULL,
  FOREIGN KEY (serie_id, intento_id) REFERENCES planilla_intentos(serie_id, id),
  UNIQUE (serie_id, numero),
  UNIQUE (serie_id, clave)
);

CREATE INDEX IF NOT EXISTS planilla_series_empresa_fecha ON planilla_series (empresa_ruc, actualizada_en DESC);

-- HU-32: la misma clave de la misma empresa devuelve el intento de carga ya guardado.
-- La unicidad es por empresa porque la primera carga todavía no tiene serie.
CREATE TABLE IF NOT EXISTS cargas_idempotencia (
  empresa_ruc text        NOT NULL,
  clave       text        NOT NULL,
  serie_id    uuid        NOT NULL,
  intento_id  uuid        NOT NULL,
  huella      text,
  creada_en   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_ruc, clave)
);

-- La huella del contenido evita devolver un intento distinto al reintentar con la misma clave.
ALTER TABLE cargas_idempotencia ADD COLUMN IF NOT EXISTS huella text;

-- El archivo original de cada intento se conserva para consultarlo desde el detalle.
-- Se guarda aparte del snapshot para no cargarlo en los listados.
CREATE TABLE IF NOT EXISTS planilla_archivos (
  intento_id  uuid PRIMARY KEY REFERENCES planilla_intentos(id) ON DELETE CASCADE,
  empresa_ruc text NOT NULL,
  nombre      text NOT NULL,
  tipo        text NOT NULL,
  tamano      integer NOT NULL,
  contenido   bytea NOT NULL,
  creado_en   timestamptz NOT NULL DEFAULT now()
);

-- HU-40: cuentas de usuario en la base de datos, como en el proyecto de Registro de Naves.
-- La contraseña se guarda con BCrypt. Tres intentos fallidos bloquean la cuenta 15 minutos.
CREATE TABLE IF NOT EXISTS usuarios (
  usuario           text PRIMARY KEY,
  nombre            text        NOT NULL,
  clave_hash        text        NOT NULL,
  rol               text        NOT NULL CHECK (rol IN ('ELABORADOR', 'OPERADOR')),
  empresa_ruc       text        NOT NULL,
  empresa_nombre    text        NOT NULL,
  activo            boolean     NOT NULL DEFAULT true,
  intentos_fallidos integer     NOT NULL DEFAULT 0,
  bloqueado_hasta   timestamptz,
  creado_en         timestamptz NOT NULL DEFAULT now()
);

-- HU-39: bitácora de auditoría. Solo se agregan filas; el trigger impide editarlas o borrarlas.
CREATE TABLE IF NOT EXISTS bitacora (
  numero      bigserial UNIQUE,
  id          uuid PRIMARY KEY,
  fecha       timestamptz NOT NULL DEFAULT now(),
  empresa_ruc text        NOT NULL,
  usuario     text        NOT NULL,
  rol         text,
  accion      text        NOT NULL,
  serie_id    uuid,
  intento_id  uuid,
  detalle     text        NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS bitacora_empresa_fecha ON bitacora (empresa_ruc, fecha DESC, numero DESC);

CREATE OR REPLACE FUNCTION bitacora_solo_agregar() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'La bitácora es de solo lectura: no se puede modificar ni borrar.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS bitacora_sin_cambios ON bitacora;
CREATE TRIGGER bitacora_sin_cambios BEFORE UPDATE OR DELETE ON bitacora
  FOR EACH ROW EXECUTE FUNCTION bitacora_solo_agregar();

DROP TRIGGER IF EXISTS bitacora_sin_vaciar ON bitacora;
CREATE TRIGGER bitacora_sin_vaciar BEFORE TRUNCATE ON bitacora
  FOR EACH STATEMENT EXECUTE FUNCTION bitacora_solo_agregar();
