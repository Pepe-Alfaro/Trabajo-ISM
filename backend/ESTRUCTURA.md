# Estructura del backend

Guía rápida de dónde va cada cosa para que el código no acabe siendo un desastre.

## Árbol

```
backend/
├── pyproject.toml      # Dependencias y config del proyecto (gestionado con uv)
├── uv.lock             # Versiones exactas (NO editar a mano, sí subir a git)
├── .python-version
├── .env.example        # Plantilla del .env (el .env NO se sube)
├── docker-compose.yml  # PostgreSQL y, con --profile api, la API
├── Dockerfile
├── alembic.ini
├── alembic/            # Migraciones de la base de datos
├── ESTRUCTURA.md       # Este archivo
├── app/                # Todo el código vive aquí
│   ├── main.py         # Punto de entrada: crea la app y registra los routers
│   ├── core/           # Configuración, sesión de BD, seguridad, errores y dependencias
│   ├── db/             # Modelos ORM (tablas) y datos iniciales
│   ├── models/         # Esquemas Pydantic de entrada/salida
│   ├── routers/        # Endpoints, un archivo por recurso
│   └── utils/          # Lógica de negocio y funciones auxiliares
└── tests/
```

## Imports

**Siempre absolutos desde `app`**:

```python
from app.core.security import hash_password
from app.db.models.user import User
from app.core.deps import CurrentUser, DbSession
```

**Nunca** relativos (`from ..utils import algo`) ni sin el prefijo (`from utils import algo`).

Para que funcionen, todo se ejecuta **desde la carpeta `backend/`**:

```bash
cd backend
uv run uvicorn app.main:app --reload
```

## Qué va en cada carpeta

### `app/core/`
Piezas comunes que usa toda la app. No hay endpoints ni lógica de negocio aquí.
- `config.py` → ajustes leídos del `.env` (`settings`).
- `db.py` → engine, `SessionLocal` y `get_db()`, que hace commit al terminar la petición o rollback si falla.
- `deps.py` → dependencias para los endpoints: `DbSession` y `CurrentUser`.
- `security.py` → hash de contraseñas, JWT y refresh tokens.
- `errors.py` → `AppError` y su manejador.

### `app/db/`
Todo lo relacionado con las **tablas**.
- `models/` → un modelo ORM por archivo (`user.py`, `workout.py`...).
- `base.py` → importa todos los modelos; lo usan Alembic y los tests.
- `seed.py` y `seed_data/` → grupos musculares y catálogo de ejercicios.

Si cambia un modelo, se crea una migración nueva con Alembic (ver `README.md`).

### `app/models/`
Esquemas **Pydantic** de entrada y salida, un archivo por recurso (`auth.py`, `workouts.py`...): `RegisterRequest`, `UserProfile`, etc.

Los modelos **no** importan de `routers` ni de `utils`.

### `app/routers/`
Los **endpoints**. Un archivo por recurso, cada uno con su propio `router`:

```python
# app/routers/routines.py
from fastapi import APIRouter

from app.core.deps import CurrentUser, DbSession

router = APIRouter(prefix="/routines", tags=["routines"])


@router.get("")
def get_routines(db: DbSession, user: CurrentUser) -> list[RoutineListItem]:
    return list_routines(db, user.id)
```

Y se registran en `main.py`:

```python
from app.routers import routines
api.include_router(routines.router)
```

Para la base de datos y el usuario autenticado se usan **siempre** `DbSession` y `CurrentUser` de `app.core.deps`, nunca `Depends(get_db)` a mano.

Los endpoints deben ser **finos**: reciben la petición, llaman a lo que haga falta y devuelven la respuesta. Si una función crece mucho o se repite, sácala a `utils/`.

### `app/utils/`
La **lógica de negocio** de cada recurso (`routines.py`, `workouts_service.py`, `social_service.py`...) y funciones auxiliares agrupadas por tema (`geo.py`, `search.py`...), **no** un `utils.py` gigante con todo.

Si un módulo necesita algo de otro, lo importa directamente (por ejemplo, workouts usa `get_routine_for_workout` de `app.utils.routines`). Nada de imports dinámicos ni copias de la misma consulta.

Los errores se lanzan con `AppError(status, code, message, field)`, que el frontend recibe como `{"error": {"code", "message", "field"}}`.

## Reglas de dependencias

Para evitar imports circulares, el flujo va en una sola dirección:

```
main  →  routers  →  utils  →  models / db / core
```

- `routers` puede importar de `utils`, `models`, `db` y `core`.
- `utils` puede importar de `models`, `db`, `core` y de otros módulos de `utils`.
- `models`, `db`, `core` y `utils` **nunca** importan de `routers` ni de `main`.

## Normas generales

- Nombres de archivos y funciones en `snake_case`, clases en `PascalCase`.
- Un archivo = una responsabilidad. Si pasa de ~300 líneas, probablemente haya que dividirlo.
- Los `__init__.py` se quedan vacíos (salvo que haya un motivo claro).
- Nada de credenciales en el código: van en un `.env` (que **no** se sube a git).
- Dependencias siempre con `uv add <paquete>`, nunca con `pip install`.
- Cada cambio va con sus tests y `uv run pytest` tiene que pasar antes de subirlo.
