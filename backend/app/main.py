from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app.core.config import settings
from app.core.deps import DbSession
from app.core.errors import AppError, register_error_handlers
from app.routers import auth, exercises, history, progress, routines, users
from app.routers.social import social_router
from app.routers.workouts import workouts_router

app = FastAPI(title="ISM API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_error_handlers(app)

api = APIRouter(prefix="/api/v1")


@api.get("/health", tags=["health"])
def health(db: DbSession) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except OperationalError as exc:
        raise AppError(503, "DB_UNAVAILABLE", "Base de datos no disponible") from exc
    return {"status": "ok"}


api.include_router(workouts_router)
api.include_router(social_router)

api.include_router(auth.router)
api.include_router(users.router)
api.include_router(exercises.router)
api.include_router(routines.router)
api.include_router(history.router)
api.include_router(progress.router)
app.include_router(api)
