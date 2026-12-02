# Backend

## Arrancar la base de datos

Desde `backend/`, con Docker en marcha:

```bash
cp .env.example .env               # solo la primera vez
docker compose up -d --wait        # PostgreSQL 16 en localhost:5432
uv run python -m app.db.init_db    # crea las tablas
uv run python -m app.db.seed       # grupos musculares y ejercicios
```

- Consola SQL: `docker compose exec db psql -U ism ism`
- Parar: `docker compose down`
- Borrar todos los datos y empezar de cero: `docker compose down -v`

De momento no hay migraciones: si cambia un modelo, hay que recrear la BBDD.

## Catálogo de ejercicios

Va en `app/db/seed_data/exercises.json` (`description`, `equipment` e `is_bodyweight` son opcionales):

```json
[{"name": "Press banca", "muscle_group": "Pecho", "equipment": "barra"}]
```

Los grupos musculares nuevos se añaden al final de la lista de `app/db/seed.py`: el id es la posición.
