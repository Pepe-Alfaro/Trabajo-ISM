import json
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.db import SessionLocal
from app.db.base import Exercise, MuscleGroup

EXERCISES_FILE = Path(__file__).parent / "seed_data" / "exercises.json"

MUSCLE_GROUPS = [
    "Pecho",
    "Espalda",
    "Hombro",
    "Bíceps",
    "Tríceps",
    "Cuádriceps",
    "Isquiotibiales",
    "Glúteo",
    "Gemelo",
    "Abdomen",
]
GROUP_IDS = {name: i for i, name in enumerate(MUSCLE_GROUPS, start=1)}


def seed_muscle_groups(db: Session) -> None:
    rows = [{"id": i, "name": name} for name, i in GROUP_IDS.items()]
    db.execute(insert(MuscleGroup).values(rows).on_conflict_do_nothing())


def seed_exercises(db: Session) -> int:
    items = json.loads(EXERCISES_FILE.read_text(encoding="utf-8"))
    for item in items:
        values = {
            "description": item.get("description"),
            "muscle_group_id": GROUP_IDS[item["muscle_group"]],
            "equipment": item.get("equipment"),
            "is_bodyweight": item.get("is_bodyweight", False),
        }
        db.execute(
            insert(Exercise)
            .values(name=item["name"], **values)
            .on_conflict_do_update(
                index_elements=["name"], index_where=text("NOT is_custom"), set_=values
            )
        )
    return len(items)


if __name__ == "__main__":
    with SessionLocal.begin() as session:
        seed_muscle_groups(session)
        total = seed_exercises(session)
    print(f"Seed: {len(MUSCLE_GROUPS)} grupos musculares, {total} ejercicios")
