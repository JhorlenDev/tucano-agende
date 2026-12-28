"""Pix "copia e cola" estático (BR Code, padrão EMV do Banco Central).

Gera só o código para o cliente pagar direto na chave do estabelecimento. Não há
intermediário nem processamento de pagamento: a conferência é feita pelo estabelecimento.
"""

import re
import unicodedata
from decimal import Decimal

GUI = "br.gov.bcb.pix"


def _field(tag: str, value: str) -> str:
    return f"{tag}{len(value):02d}{value}"


def _ascii(text: str, limit: int) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    plain = re.sub(r"[^A-Za-z0-9 .\-]", "", plain).strip().upper()
    return plain[:limit] or "NA"


def crc16(payload: str) -> str:
    """CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF)."""
    crc = 0xFFFF
    for byte in payload.encode():
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) if crc & 0x8000 else (crc << 1)
            crc &= 0xFFFF
    return f"{crc:04X}"


KEY_TYPES = [("cpf", "CPF"), ("cnpj", "CNPJ"), ("phone", "Celular"), ("email", "E-mail"), ("random", "Chave aleatória")]


def normalize_key(key: str, kind: str) -> str:
    k = (key or "").strip()
    if kind == "email":
        return k.lower()
    if kind == "random":
        return k.lower()
    digits = re.sub(r"\D", "", k)
    if kind == "phone":
        if digits.startswith("55") and len(digits) in (12, 13):
            digits = digits[2:]
        return f"+55{digits}"
    return digits


def _valid_cpf(digits: str) -> bool:
    if len(digits) != 11 or len(set(digits)) == 1:
        return False
    for size in (9, 10):
        total = sum(int(d) * w for d, w in zip(digits[:size], range(size + 1, 1, -1), strict=False))
        if (total * 10 % 11) % 10 != int(digits[size]):
            return False
    return True


def _valid_cnpj(digits: str) -> bool:
    if len(digits) != 14 or len(set(digits)) == 1:
        return False
    for size in (12, 13):
        weights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2][13 - size:]
        total = sum(int(d) * w for d, w in zip(digits[:size], weights, strict=False))
        check = 11 - total % 11
        if (0 if check >= 10 else check) != int(digits[size]):
            return False
    return True


def validate_key(key: str, kind: str) -> str | None:
    """Retorna a mensagem de erro, ou None se a chave é válida para o tipo."""
    if not (key or "").strip():
        return "Informe a chave Pix."
    k = normalize_key(key, kind)
    if kind == "cpf":
        return None if _valid_cpf(k) else "CPF inválido."
    if kind == "cnpj":
        return None if _valid_cnpj(k) else "CNPJ inválido."
    if kind == "phone":
        return None if re.fullmatch(r"\+55\d{10,11}", k) else "Celular inválido (use DDD + número)."
    if kind == "email":
        return None if re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", k) and len(k) <= 77 else "E-mail inválido."
    if kind == "random":
        return None if re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", k) else "Chave aleatória inválida."
    return "Tipo de chave inválido."


def brcode(*, key: str, kind: str, name: str, city: str, amount: Decimal | None = None, txid: str = "***",
           description: str = "") -> str:
    account = _field("00", GUI) + _field("01", normalize_key(key, kind))
    if description:
        account += _field("02", _ascii(description, 40))
    txid = re.sub(r"[^A-Za-z0-9]", "", txid)[:25] or "***"
    payload = (
        _field("00", "01")
        + _field("26", account)
        + _field("52", "0000")
        + _field("53", "986")
        + (_field("54", f"{amount:.2f}") if amount is not None else "")
        + _field("58", "BR")
        + _field("59", _ascii(name, 25))
        + _field("60", _ascii(city, 15))
        + _field("62", _field("05", txid))
        + "6304"
    )
    return payload + crc16(payload)
