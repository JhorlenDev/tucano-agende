import hashlib
import re
import secrets
import string

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sem caracteres ambíguos


def normalize_phone(value: str | None) -> str:
    """Normaliza telefone brasileiro para apenas dígitos com DDI 55."""
    digits = re.sub(r"\D", "", value or "")
    if not digits:
        return ""
    if digits.startswith("00"):
        digits = digits[2:]
    if len(digits) in (10, 11):
        digits = "55" + digits
    return digits


def mask_phone(value: str | None) -> str:
    digits = re.sub(r"\D", "", value or "")
    if len(digits) < 4:
        return "****"
    return f"{'*' * (len(digits) - 4)}{digits[-4:]}"


def generate_code(length: int = 8) -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(length))


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def slug_is_valid(slug: str) -> bool:
    allowed = set(string.ascii_lowercase + string.digits + "-")
    return 3 <= len(slug) <= 60 and set(slug) <= allowed and not slug.startswith("-") and not slug.endswith("-")
