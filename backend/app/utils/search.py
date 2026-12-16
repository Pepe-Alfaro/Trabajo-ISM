import unicodedata

from sqlalchemy import ColumnElement, func

ACCENT_SRC = "áéíóúüñàèìòùâêîôûäëïöç"
ACCENT_DST = "aeiouunaeiouaeiouaeioc"


def normalize_search_text(text: str) -> str:
    """Lowercase and strip diacritics for accent-insensitive search."""
    decomposed = unicodedata.normalize("NFKD", text.strip().lower())
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def accent_insensitive_equals(column: ColumnElement[str], value: str) -> ColumnElement[bool]:
    normalized_column = func.translate(func.lower(column), ACCENT_SRC, ACCENT_DST)
    return normalized_column == normalize_search_text(value)


def accent_insensitive_contains(column: ColumnElement[str], query: str) -> ColumnElement[bool]:
    """Return a SQLAlchemy predicate matching substring without accents or case."""
    normalized_query = _escape_like(normalize_search_text(query))
    normalized_column = func.translate(func.lower(column), ACCENT_SRC, ACCENT_DST)
    return normalized_column.like(f"%{normalized_query}%", escape="\\")
