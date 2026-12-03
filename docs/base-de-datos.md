# Base de datos PostgreSQL paso a paso

Guía para levantar la API con PostgreSQL en Windows (Git Bash) y administrar los usuarios (HU-40) y la bitácora (HU-39).

## Lo primero que hay que saber

- **No hay que crear tablas a mano.** Al arrancar con `DATABASE_URL`, la API ejecuta `api/src/store/esquema.sql`. Ese archivo crea todas las tablas (`usuarios`, `bitacora`, planillas, intentos, archivos) y el trigger que protege la bitácora. Se puede ejecutar muchas veces sin dañar datos.
- **Tampoco hay que crear las cuentas.** Al arrancar se insertan `operador`, `ana.contabilidad`, `elaborador`, `empresa.dos` y `bloqueo`, todas con la contraseña `demo1234` cifrada con BCrypt. Si una cuenta ya existe, no se toca.
- Solo hay que tener un servidor PostgreSQL con una base y un usuario. Hay dos maneras: con Docker (opción A, la más corta) o con PostgreSQL instalado en Windows (opción B).
- Sin `DATABASE_URL` la API guarda todo en memoria, con las mismas reglas, y lo pierde al reiniciarse.

## Opción A · Con Docker Desktop

1. Abre Docker Desktop y espera a que diga que está corriendo.
2. En Git Bash, desde la raíz del repo:

```bash
docker compose up --build
```

Esto crea la base `planillas` (usuario `planillas`, contraseña `planillas`, puerto 5432) y arranca la API en el puerto 3000. Espera el mensaje `API de planillas lista` con `"almacenamiento":"postgres"`.

3. En otra ventana, el portal:

```bash
cd web
VITE_API_URL=http://localhost:3000 npm run dev
```

4. Para comprobar que las tablas existen (en una tercera ventana, desde la raíz):

```bash
docker compose exec -T db psql -U planillas -c "\dt"
docker compose exec -T db psql -U planillas -c "SELECT usuario, rol, left(clave_hash, 7) AS hash FROM usuarios;"
```

El hash empieza con `$2b$10$`, que es el formato de BCrypt.

5. Para apagar: Ctrl+C en la ventana de Docker y `docker compose down`. Los datos se conservan para la próxima vez. Con `docker compose down -v` se borra la base y se empieza de cero.

## Opción B · Con PostgreSQL instalado en Windows

1. Descarga el instalador de PostgreSQL 16 desde https://www.postgresql.org/download/windows/ e instálalo con las opciones por defecto. Anota la contraseña que pongas al usuario `postgres` y deja el puerto 5432.
2. Abre **SQL Shell (psql)** desde el menú Inicio. Pulsa Enter en Server, Database, Port y Username para aceptar los valores por defecto, y escribe la contraseña de `postgres`.
3. Crea el usuario y la base del proyecto:

```sql
CREATE USER planillas WITH PASSWORD 'planillas';
CREATE DATABASE planillas OWNER planillas;
```

Escribe `\q` para salir.

4. En Git Bash, desde la raíz del repo, arranca la API apuntando a esa base:

```bash
cd api
export DATABASE_URL=postgres://planillas:planillas@localhost:5432/planillas
npm start
```

En el primer arranque se crean las tablas y las cuentas. Debe decir `API de planillas lista` con `"almacenamiento":"postgres"`.

5. En otra ventana, el portal: `cd web` y `VITE_API_URL=http://localhost:3000 npm run dev`.
6. Para ver las tablas, en SQL Shell conéctate con Database `planillas` y Username `planillas`, y escribe `\dt`. También sirve pgAdmin: Servers > PostgreSQL 16 > Databases > planillas > Schemas > public > Tables.

No uses las opciones A y B al mismo tiempo: las dos usan el puerto 5432.

## Administrar usuarios

Desde `api`, con `DATABASE_URL` definida igual que en el paso 4 de la opción B (con Docker usa la misma dirección, porque el puerto 5432 queda expuesto):

```bash
export DATABASE_URL=postgres://planillas:planillas@localhost:5432/planillas
npm run usuarios -- listar
npm run usuarios -- crear maria.operadora OPERADOR 155123456-2-2020 "María Operadora" Clave-2026
npm run usuarios -- desbloquear bloqueo
```

- El rol es `ELABORADOR` o `OPERADOR`.
- El RUC tiene que ser uno de los dos de demostración: `155123456-2-2020` o `155987654-1-2021`.
- La contraseña debe tener al menos 8 caracteres. Se guarda cifrada con BCrypt.
- Crear y desbloquear quedan registrados en la bitácora como `administrador`.

El mismo desbloqueo también se puede hacer por SQL, como en el proyecto de Registro de Naves:

```sql
UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE usuario = 'bloqueo';
```

## Consultas útiles

```sql
-- Cuentas y su estado de bloqueo
SELECT usuario, rol, empresa_ruc, intentos_fallidos, bloqueado_hasta FROM usuarios ORDER BY usuario;

-- Últimos movimientos de la bitácora
SELECT fecha, usuario, accion, detalle FROM bitacora ORDER BY numero DESC LIMIT 20;

-- Comprobar que la bitácora no se puede alterar: debe responder
-- "La bitácora es de solo lectura: no se puede modificar ni borrar."
DELETE FROM bitacora;
```

## Pruebas contra PostgreSQL

Las 3 pruebas que salen omitidas en `npm test` necesitan una base. Con cualquiera de las dos opciones levantada:

```bash
cd api
TEST_DATABASE_URL=postgres://planillas:planillas@localhost:5432/planillas npm test
```

Deben salir 0 omitidas y 0 fallidas. Las pruebas crean usuarios y empresas con nombres al azar, así que se pueden repetir sobre la misma base.

## Problemas frecuentes

| Mensaje | Qué hacer |
|---|---|
| `password authentication failed for user "planillas"` | El usuario o la contraseña no coinciden con `DATABASE_URL`. Revisa el paso 3 de la opción B. |
| `connect ECONNREFUSED 127.0.0.1:5432` | PostgreSQL no está corriendo. Abre Docker Desktop o inicia el servicio `postgresql-x64-16` en Servicios de Windows. |
| `port is already allocated` (Docker) | Ya hay algo en el puerto 5432 o 3000: un PostgreSQL instalado o la API de `npm start`. Ciérralo. |
| `permission denied for schema public` | La base no pertenece al usuario `planillas`. En SQL Shell como `postgres`: `ALTER DATABASE planillas OWNER TO planillas;` |
| La cuenta `bloqueo` sigue bloqueada | Espera 15 minutos o usa `npm run usuarios -- desbloquear bloqueo`. |
