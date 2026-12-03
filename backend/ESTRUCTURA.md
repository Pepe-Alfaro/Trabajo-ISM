# Estructura del backend

Guía rápida de dónde va cada cosa para que el código no acabe siendo un desastre.

## Árbol

```
backend/
├── pyproject.toml      # Dependencias y config del proyecto (gestionado con uv)
├── uv.lock             # Versiones exactas (NO editar a mano, sí subir a git)
├── alembic/            # Migraciones de la BBDD (solo las crea Jorge)
├── tests/              # Tests con pytest, conftest.py con las fixtures comunes
└── app/
    ├── main.py         # Crea la app, CORS, errores y un include_router por módulo
    ├── core/           # Config, BBDD, seguridad, dependencias y errores comunes
    ├── db/             # Modelos (uno por tabla), base.py y seed
    ├── auth/           # Módulo de Jorge: cuenta y perfil
    ├── social/         # Módulo de Carlos
    └── <módulo>/       # Cada módulo nuevo con la misma forma
```

## Módulos

Cada parte de la app es una carpeta dentro de `app/` con:

- `router.py` → los endpoints, con su `router = APIRouter(prefix="/users", tags=["users"])`.
- `schemas.py` → esquemas Pydantic de entrada y salida (`UserCreate`, `UserRead`...).
- `service.py` → la lógica y las consultas. Lo que otro módulo necesite de este se pide aquí, nunca a su `router.py`.

El router se registra en `main.py`:

```python
from app.auth import router as auth
api.include_router(auth.router)
```

Los endpoints deben ser **finos**: reciben la petición, llaman al `service` y devuelven la respuesta.

## Lo común (`app/core/`)

```python
from app.core.deps import CurrentUser, DbSession
from app.core.errors import AppError

@router.get("/me")
def read_me(user: CurrentUser, db: DbSession): ...

raise AppError(409, "EMAIL_TAKEN", "Ese correo ya está registrado", field="email")
```

- `DbSession` es una sesión por petición: hace commit al terminar el endpoint y rollback si salta cualquier excepción, incluido un `AppError`. Si algo tiene que guardarse aunque luego devuelvas un error, haz `db.commit()` antes de lanzarlo.
- `CurrentUser` exige un `Authorization: Bearer <token>` válido; si no, 401 `INVALID_TOKEN`.

## Base de datos

- Los modelos están en `app/db/models/`, uno por tabla, y todos importados en `app/db/base.py`.
- Cualquier cambio en un modelo va con una migración nueva de Alembic. Nunca se edita una migración que ya esté en `main`.

## Tests

En `tests/`, un fichero por módulo (`test_auth.py`, `test_social.py`...). Usan una BBDD aparte (`ism_test`) que se crea sola y se vacía entre tests.

```python
def test_algo(client, auth_client):
    anonimo = client.get("/api/v1/health")
    jorge = auth_client(username="jorge_m")
    carlos = auth_client()
    jorge.get("/api/v1/users/me")
    jorge.user
```

`auth_client()` crea un usuario (contraseña `Sentadilla123`) y devuelve un cliente ya autenticado. Lleva `.user`, `.refresh_token` y `.session_id`.

## Imports

**Siempre absolutos desde `app`**: `from app.core.deps import CurrentUser`. **Nunca** relativos (`from ..core import deps`).

Todo se ejecuta **desde la carpeta `backend/`**.

## Reglas de dependencias

```
main  →  módulos  →  core / db
```

- Un módulo puede usar el `service.py` de otro, nunca su `router.py`.
- `core` y `db` nunca importan de los módulos ni de `main`.

## Normas generales

- Nombres de archivos y funciones en `snake_case`, clases en `PascalCase`.
- Un archivo = una responsabilidad. Si pasa de ~300 líneas, probablemente haya que dividirlo.
- Los `__init__.py` se quedan vacíos (salvo que haya un motivo claro).
- Nada de credenciales en el código: van en un `.env` (que **no** se sube a git).
- Dependencias siempre con `uv add <paquete>`, nunca con `pip install`.
