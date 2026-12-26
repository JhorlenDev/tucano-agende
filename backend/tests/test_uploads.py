"""Upload e remoção de imagens (logo, foto, imagem de serviço)."""

import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

pytestmark = pytest.mark.django_db


def png(name="img.png", size=(64, 64)):
    buf = io.BytesIO()
    Image.new("RGB", size, "#10b981").save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


def test_logo_upload_and_remove(owner_api, ctx):
    r = owner_api.patch("/api/v1/tenants/current/", {"logo": png()}, format="multipart")
    assert r.status_code == 200, r.content
    assert r.json()["logo"]
    r = owner_api.patch("/api/v1/tenants/current/", {"logo": ""}, format="multipart")
    assert r.status_code == 200, r.content
    assert not r.json()["logo"]


def test_rejects_non_image(owner_api):
    bad = SimpleUploadedFile("x.png", b"not an image", content_type="image/png")
    r = owner_api.patch("/api/v1/tenants/current/", {"logo": bad}, format="multipart")
    assert r.status_code == 400


def test_professional_photo_remove(owner_api, ctx):
    url = f"/api/v1/professionals/{ctx.professional.pk}/"
    assert owner_api.patch(url, {"photo": png()}, format="multipart").status_code == 200
    r = owner_api.patch(url, {"photo": ""}, format="multipart")
    assert r.status_code == 200, r.content
    assert not r.json()["photo"]
