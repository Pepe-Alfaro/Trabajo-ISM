# Backend

## Arrancar la base de datos

Desde `backend/`, con Docker en marcha:

```bash
cp .env.example .env               # solo la primera vez
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env   # solo la primera vez
docker compose up -d --wait        # PostgreSQL 16 en localhost:5432
uv run alembic upgrade head        # crea o actualiza las tablas
uv run python -m app.db.seed       # grupos musculares y ejercicios
```

- Consola SQL: `docker compose exec db psql -U ism ism`
- Parar: `docker compose down`
- Borrar todos los datos y empezar de cero: `docker compose down -v`

Si ya tenías las tablas creadas con `init_db`, ejecuta una sola vez `uv run alembic stamp head` en lugar de `upgrade head`.

Si cambia un modelo, se crea una migración nueva; nunca se edita una que ya esté en `main`:

```bash
uv run alembic revision --autogenerate -m "add something"
```

## Arrancar la app

Hace falta [uv](https://docs.astral.sh/uv/), que instala Python 3.14 si no lo tienes. Desde `backend/`:

```bash
uv sync                     # instala las dependencias
uv run uvicorn app.main:app --reload
```

- Comprobar que funciona: http://localhost:8000/api/v1/health (503 si la base de datos no está en marcha)
- Documentación de la API: http://localhost:8000/docs

Todas las rutas cuelgan de `/api/v1`:

| Prefijo | Qué hace |
|---|---|
| `/auth` | registro, login, refresco de tokens y logout |
| `/users/me` | ver y editar el perfil, cambiar la contraseña y borrar la cuenta |
| `/muscle-groups`, `/exercises` | catálogo de ejercicios |
| `/routines` | rutinas del usuario |
| `/workouts` | iniciar, finalizar y descartar entrenamientos |
| `/history` | entrenamientos finalizados |
| `/progress` | progreso por ejercicio |
| `/social` | visibilidad, usuarios cercanos y solicitudes para entrenar juntos |

Salvo `/health`, `/auth/register`, `/auth/login` y `/auth/refresh`, todas necesitan la cabecera `Authorization: Bearer <access_token>`.

Mientras la API está arrancada, cada `CLEANUP_INTERVAL_SECONDS` segundos (60 por defecto) se borran las presencias caducadas y los entrenamientos que llevan más de 12 horas activos.

Para levantar la API en Docker en vez de con `uvicorn` (aplica las migraciones al arrancar):

```bash
docker compose --profile api up -d --build --wait
```

## Tests

Con la base de datos en marcha:

```bash
uv run pytest
```

Usan una base de datos aparte, `ism_test`, que se crea de cero en cada ejecución. La fixture `auth_client()` de `tests/conftest.py` crea un usuario y devuelve un cliente ya autenticado.

Los tests de cada módulo van en `tests/test_<módulo>.py`, o en una carpeta `tests/<módulo>/` si son muchos.

## Catálogo de ejercicios

Va en `app/db/seed_data/exercises.json` (`description`, `equipment` e `is_bodyweight` son opcionales):

```json
[{"name": "Press banca", "muscle_group": "Pecho", "equipment": "barra"}]
```

Los grupos musculares nuevos se añaden al final de la lista de `app/db/seed.py`: el id es la posición.
