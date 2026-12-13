"""Lo que nunca llega al modelo: documentos, celulares y correos se reemplazan antes de la llamada."""

from __future__ import annotations

import re

_DOC = re.compile(r"(?<![\w-])\d[\d.\s]{5,13}\d(?![\w-])")
_MAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")


def redactar(text: str) -> str:
    """«mi cédula es 1088000202 y mi cel 3104567890» → «mi cédula es [NÚMERO] y mi cel [NÚMERO]»."""
    text = _MAIL.sub("[CORREO]", text)
    return _DOC.sub(lambda m: "[NÚMERO]" if len(re.sub(r"\D", "", m.group())) >= 6 else m.group(), text)
