"""Errores 422 en español para los routers del ciudadano (formulario y chat los muestran tal cual).

Se usa como `APIRouter(route_class=SpanishValidationRoute)`: conserva la forma estándar de FastAPI
(`{"detail": [{"loc", "msg", "type"}]}`) y solo traduce `msg`. No afecta a otros routers.
"""

from collections.abc import Callable

from fastapi import Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute

_MESSAGES = {
    "missing": "Este campo es obligatorio.",
    "string_too_short": "Es demasiado corto.",
    "string_too_long": "Es demasiado largo.",
    "string_type": "Debe ser un texto.",
    "string_pattern_mismatch": "El formato no es válido.",
    "too_short": "Elige al menos una opción.",
    "too_long": "Hay demasiadas opciones.",
    "list_type": "Debe ser una lista de opciones.",
    "bool_type": "Debe ser sí o no.",
    "bool_parsing": "Debe ser sí o no.",
    "uuid_type": "El identificador no es válido.",
    "uuid_parsing": "El identificador no es válido.",
    "date_type": "Escribe la fecha en formato AAAA-MM-DD.",
    "date_parsing": "Escribe la fecha en formato AAAA-MM-DD.",
    "date_from_datetime_parsing": "Escribe la fecha en formato AAAA-MM-DD.",
    "date_from_datetime_inexact": "Escribe solo la fecha (AAAA-MM-DD), sin hora.",
    "model_attributes_type": "Falta este bloque de datos o no tiene la forma esperada.",
    "dict_type": "Falta este bloque de datos o no tiene la forma esperada.",
    "extra_forbidden": "Este dato no se puede guardar aquí.",
    "greater_than_equal": "El valor es demasiado pequeño.",
    "less_than_equal": "El valor es demasiado grande.",
    "json_invalid": "El cuerpo de la petición no es un JSON válido.",
}


def translate_errors(errors: list[dict]) -> list[dict]:
    out = []
    for err in errors:
        kind = err.get("type", "")
        if kind == "value_error":
            msg = str(err.get("msg", "")).removeprefix("Value error, ")
        elif kind == "literal_error":
            expected = str((err.get("ctx") or {}).get("expected", "")).replace("' or '", "' o '")
            msg = f"Opción no válida. Usa una de: {expected}." if expected else "Opción no válida."
        else:
            msg = _MESSAGES.get(kind, "Dato no válido.")
        # Sin `input`: no devolver documento ni celular en los errores.
        out.append({"type": kind, "loc": list(err.get("loc", ())), "msg": msg})
    return out


class SpanishValidationRoute(APIRoute):
    def get_route_handler(self) -> Callable:
        original = super().get_route_handler()

        async def handler(request: Request) -> Response:
            try:
                return await original(request)
            except RequestValidationError as exc:
                raise RequestValidationError(translate_errors(exc.errors()), body=exc.body) from None

        return handler
