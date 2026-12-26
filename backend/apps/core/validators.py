from django.conf import settings
from django.core.exceptions import ValidationError
from PIL import Image

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}


def validate_image_upload(file) -> None:
    """Valida tamanho e conteúdo real da imagem (não confia na extensão)."""
    if file.size > settings.MAX_IMAGE_UPLOAD_BYTES:
        raise ValidationError("A imagem deve ter no máximo 3 MB.")
    try:
        pos = file.tell()
        image = Image.open(file)
        image.verify()
        fmt = image.format
        file.seek(pos)
    except Exception:
        raise ValidationError("Arquivo de imagem inválido.")
    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise ValidationError("Formatos aceitos: JPG, PNG ou WEBP.")


def tenant_upload_path(instance, filename: str, folder: str) -> str:
    import uuid
    from pathlib import Path

    ext = Path(filename).suffix.lower()[:5] or ".jpg"
    tenant_id = getattr(instance, "tenant_id", None) or getattr(instance, "id", "shared")
    return f"tenants/{tenant_id}/{folder}/{uuid.uuid4().hex}{ext}"
