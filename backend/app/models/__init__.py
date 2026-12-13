"""Modelos del núcleo (docs/modelo-datos.md). Importarlos aquí los registra en Base.metadata."""

from app.models.audit import AuditLog, ViewLog
from app.models.chat import ChatTrace
from app.models.deliveries import Batch, Delivery, DuplicateAlert
from app.models.entities import Agreement, AppUser, Entity, Program
from app.models.geo import Comuna, Municipality
from app.models.people import IdentityAccess, Person, ProductiveUnit, VaultIdentity
from app.models.reports import Dispute, Report
from app.models.requests import Draft, Request, RequestEvent, Review

__all__ = [
    "Agreement", "AppUser", "AuditLog", "Batch", "ChatTrace", "Comuna", "Delivery", "Dispute", "Draft",
    "DuplicateAlert", "Entity", "IdentityAccess", "Municipality", "Person", "Program",
    "ProductiveUnit", "Report", "Request", "RequestEvent", "Review", "VaultIdentity", "ViewLog",
]
