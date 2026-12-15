FROM ghcr.io/astral-sh/uv:python3.14-trixie-slim

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy

COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev --no-install-project

COPY . .
RUN uv sync --locked --no-dev

CMD ["sh", "-c", "uv run --no-sync alembic upgrade head && uv run --no-sync python -m app.db.seed && exec uv run --no-sync uvicorn app.main:app --host 0.0.0.0 --port 8000"]
