from uuid import UUID

from sqlalchemy.orm import Session


def deactivate_visibility(db: Session, user_id: UUID) -> None:
    """Desactiva la visibilidad del usuario y cancela sus solicitudes pendientes.

    Contrato público del Sprint 0 (implementación completa en el módulo social).
    """
    pass


def on_user_deleted(db: Session, user_id: UUID) -> None:
    """Limpia la presencia y cancela solicitudes pendientes antes de borrar una cuenta.

    Contrato público del Sprint 0 (implementación completa en el módulo social).
    """
    pass
