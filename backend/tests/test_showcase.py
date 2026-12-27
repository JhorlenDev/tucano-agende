"""Portfólio, avaliações de clientes e categorias com ícone na página pública."""

import pytest
from rest_framework.test import APIClient

from apps.appointments.models import Appointment, AppointmentStatus
from apps.showcase.models import Review
from apps.tenants.models import Role

from .conftest import add_member, auth
from .test_public import booking_payload
from .test_uploads import png

pytestmark = pytest.mark.django_db


@pytest.fixture
def pub():
    return APIClient()


def _booked(pub, ctx):
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json")
    assert r.status_code == 201, r.content
    return r.json()


def _complete(code):
    Appointment.objects.filter(code=code).update(status=AppointmentStatus.COMPLETED)


def test_customer_reviews_completed_appointment_once(pub, ctx):
    body = _booked(pub, ctx)
    url = f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/review/"

    r = pub.post(url, {"token": body["token"], "rating": 5}, format="json")
    assert r.status_code == 400  # ainda não finalizado

    _complete(body["code"])
    lookup = pub.get(f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/", {"token": body["token"]}).json()
    assert lookup["can_review"] is True and lookup["review"] is None

    r = pub.post(url, {"phone": "(11) 97777-6666", "rating": 4, "comment": "Muito bom!"}, format="json")
    assert r.status_code == 201, r.content
    assert pub.post(url, {"token": body["token"], "rating": 5}, format="json").status_code == 400

    lookup = pub.get(f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/", {"token": body["token"]}).json()
    assert lookup["can_review"] is False and lookup["review"]["rating"] == 4

    data = pub.get(f"/api/v1/public/{ctx.tenant.slug}/reviews/").json()
    assert data["count"] == 1 and data["average"] == 4.0
    item = data["results"][0]
    assert item["author"] == "Paula L."  # sem sobrenome completo nem telefone
    assert "phone" not in item and item["comment"] == "Muito bom!"
    tenant = pub.get(f"/api/v1/public/{ctx.tenant.slug}/").json()
    assert tenant["rating"] == {"average": 4.0, "count": 1}


def test_review_requires_valid_credentials_and_rating(pub, ctx):
    body = _booked(pub, ctx)
    _complete(body["code"])
    url = f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/review/"
    assert pub.post(url, {"phone": "(11) 90000-0000", "rating": 5}, format="json").status_code == 404
    assert pub.post(url, {"token": body["token"], "rating": 6}, format="json").status_code == 400
    assert not Review.objects.exists()


def test_owner_hides_review_from_public_page(pub, ctx, owner_api):
    body = _booked(pub, ctx)
    _complete(body["code"])
    pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/review/",
             {"token": body["token"], "rating": 2, "comment": "texto"}, format="json")
    review = owner_api.get("/api/v1/reviews/").json()["results"][0]
    assert review["customer_name"] == "Paula Lima"
    r = owner_api.patch(f"/api/v1/reviews/{review['id']}/", {"is_published": False, "rating": 5}, format="json")
    assert r.status_code == 200 and r.json()["rating"] == 2  # nota não é editável pelo estabelecimento
    data = pub.get(f"/api/v1/public/{ctx.tenant.slug}/reviews/").json()
    assert data["count"] == 0 and data["results"] == [] and data["average"] is None


def test_reviews_are_isolated_between_tenants(pub, ctx, other, api):
    body = _booked(pub, ctx)
    _complete(body["code"])
    pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/review/",
             {"token": body["token"], "rating": 5}, format="json")
    other_api = auth(APIClient(), other.owner)
    assert other_api.get("/api/v1/reviews/").json()["results"] == []
    review_id = Review.objects.get().pk
    assert other_api.patch(f"/api/v1/reviews/{review_id}/", {"is_published": False}, format="json").status_code == 404
    assert pub.get(f"/api/v1/public/{other.tenant.slug}/reviews/").json()["count"] == 0
    # o código de um estabelecimento não funciona no slug de outro
    r = pub.post(f"/api/v1/public/{other.tenant.slug}/appointments/{body['code']}/review/",
                 {"token": body["token"], "rating": 1}, format="json")
    assert r.status_code == 404


def test_portfolio_upload_public_listing_and_permissions(pub, ctx, other, owner_api, api):
    r = owner_api.post("/api/v1/portfolio/", {"image": png(), "caption": "Corte degradê"}, format="multipart")
    assert r.status_code == 201, r.content
    photo_id = r.json()["id"]
    photos = pub.get(f"/api/v1/public/{ctx.tenant.slug}/portfolio/").json()
    assert len(photos) == 1 and photos[0]["caption"] == "Corte degradê" and photos[0]["image"].startswith("http")
    assert pub.get(f"/api/v1/public/{ctx.tenant.slug}/").json()["portfolio_count"] == 1

    assert owner_api.post("/api/v1/portfolio/", {"caption": "sem foto"}, format="multipart").status_code == 400

    user, _, _ = add_member(ctx, Role.PROFESSIONAL, "pro@x.com", with_professional=True)
    pro_api = auth(APIClient(), user)
    assert pro_api.post("/api/v1/portfolio/", {"image": png()}, format="multipart").status_code == 403

    other_api = auth(APIClient(), other.owner)
    assert other_api.delete(f"/api/v1/portfolio/{photo_id}/").status_code == 404
    assert pub.get(f"/api/v1/public/{other.tenant.slug}/portfolio/").json() == []

    assert owner_api.delete(f"/api/v1/portfolio/{photo_id}/").status_code == 204
    assert pub.get(f"/api/v1/public/{ctx.tenant.slug}/portfolio/").json() == []


def test_category_icon(owner_api, ctx, pub):
    r = owner_api.post("/api/v1/service-categories/", {"name": "Cabelo", "icon": "scissors"}, format="json")
    assert r.status_code == 201, r.content
    assert owner_api.post("/api/v1/service-categories/", {"name": "Barba", "icon": "<svg>"}, format="json").status_code == 400
    ctx.service.category_id = r.json()["id"]
    ctx.service.save()
    svc = pub.get(f"/api/v1/public/{ctx.tenant.slug}/services/").json()[0]
    assert svc["category"] == "Cabelo" and svc["category_icon"] == "scissors"


def test_social_links_on_public_page(owner_api, pub, ctx):
    r = owner_api.patch("/api/v1/tenants/current/", {"instagram": "@meusalao", "tiktok": "meusalao",
                                                     "website": "https://meusalao.com.br"}, format="json")
    assert r.status_code == 200, r.content
    data = pub.get(f"/api/v1/public/{ctx.tenant.slug}/").json()
    assert data["tiktok"] == "meusalao" and data["website"] == "https://meusalao.com.br"
    assert owner_api.patch("/api/v1/tenants/current/", {"website": "javascript:alert(1)"}, format="json").status_code == 400


@pytest.mark.parametrize("color,ok", [("#ffffff", False), ("#f4c2d4", False), ("#7c3aed", True), ("#2f7d62", True)])
def test_brand_color_must_be_readable(owner_api, color, ok):
    r = owner_api.patch("/api/v1/tenants/current/", {"primary_color": color}, format="json")
    assert (r.status_code == 200) is ok, r.json()
    if not ok:
        assert "muito clara" in str(r.json()).lower()
