"""Dependencias comunes de los routers: sesión de BD, usuario autenticado y control por rol.

Uso:
    @router.get(..., dependencies=[Depends(require_roles("entity_operator", "entity_admin"))])
    def handler(user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)): ...

El filtro por entidad (user.entity_id) lo aplica cada servicio en su consulta.
"""

import uuid
from collections.abc import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.auth import AuthError, decode_token
from app.core.citizen_token import CitizenTokenError, decode_citizen_token
from app.db.session import get_db
from app.models import AppUser
from app.models.common import USER_ROLES

__all__ = ["get_db", "get_current_user", "get_optional_user", "require_roles", "get_current_citizen"]

_bearer = HTTPBearer(auto_error=False, description="Access token de Supabase Auth")


def _unauthorized(message: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=message,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> AppUser:
    """401 si no hay token válido; 403 si el usuario no está registrado en la plataforma o está inactivo."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Debe iniciar sesión para acceder a este recurso.")
    try:
        claims = decode_token(credentials.credentials)
    except AuthError as exc:
        raise _unauthorized(exc.message) from exc
    try:
        user_id = uuid.UUID(str(claims["sub"]))
    except (KeyError, ValueError) as exc:
        raise _unauthorized("Token inválido.") from exc

    user = db.get(AppUser, user_id)
    if user is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Su usuario no está habilitado en la plataforma.")
    if not user.active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Su usuario está inactivo. Contacte al administrador.")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> AppUser | None:
    """Para endpoints públicos que cambian si quien llama es un usuario de entidad (p. ej. registro
    hecho por un gestor en campo). Sin token o con un citizen_token → None. Con un token de
    Supabase inválido → 401 (no se trata en silencio como anónimo).
    """
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        return None
    try:
        decode_citizen_token(credentials.credentials)
        return None
    except CitizenTokenError:
        pass
    return get_current_user(credentials, db)


def require_roles(*roles: str) -> Callable[..., AppUser]:
    """Dependencia que exige uno de los roles de `app_user.role`. Devuelve el usuario."""
    unknown = set(roles) - set(USER_ROLES)
    if not roles or unknown:
        raise ValueError(f"Roles no válidos: {sorted(unknown) or 'ninguno'}")

    def _dependency(user: AppUser = Depends(get_current_user)) -> AppUser:
        if user.role not in roles:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, detail="No tiene permisos para realizar esta acción."
            )
        return user

    return _dependency


# --- Sesión ciudadana (consulta sin cuenta, «Mi espacio») ------------------------------------

_citizen_bearer = HTTPBearer(auto_error=False, description="citizen_token de POST /api/v1/consulta (15 min)")


def get_current_citizen(
    credentials: HTTPAuthorizationCredentials | None = Depends(_citizen_bearer),
) -> dict:
    """Claims del token ciudadano (`sub` = person_key). 401 si falta, es inválido o venció."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Consulta con tu documento para entrar a Mi espacio.")
    try:
        return decode_citizen_token(credentials.credentials)
    except CitizenTokenError as exc:
        raise _unauthorized(exc.message) from exc
