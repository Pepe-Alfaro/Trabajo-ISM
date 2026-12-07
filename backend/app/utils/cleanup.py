import asyncio
import logging

from app.core.db import SessionLocal
from app.utils.social_service import cleanup_expired_presences
from app.utils.workouts_service import cleanup_stale_active_workouts

logger = logging.getLogger(__name__)


def run_cleanup() -> None:
    with SessionLocal.begin() as db:
        cleanup_expired_presences(db)
        cleanup_stale_active_workouts(db)


async def cleanup_loop(interval_seconds: float) -> None:
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            await asyncio.to_thread(run_cleanup)
        except Exception:
            logger.exception("Error en la limpieza periódica")
