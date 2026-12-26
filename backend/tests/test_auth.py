import pytest
from django.conf import settings
from rest_framework.test import APIClient

from apps.accounts.models import User

pytestmark = pytest.mark.django_db


def test_register_sets_httponly_cookies():
    c = APIClient()
    r = c.post("/api/v1/auth/register/", {
        "full_name": "Ana Souza", "email": "Ana@Exemplo.com", "password": "Tucano@2026!", "accept_terms": True,
    }, format="json")
    assert r.status_code == 201, r.content
    assert User.objects.filter(email="ana@exemplo.com").exists()
    cookie = r.cookies[settings.AUTH_COOKIE_ACCESS]
    assert cookie["httponly"]
    assert "password" not in r.json()


def test_register_requires_terms_and_strong_password():
    c = APIClient()
    r = c.post("/api/v1/auth/register/", {"full_name": "X", "email": "x@x.com", "password": "12345678", "accept_terms": False}, format="json")
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "validation_error"


def test_login_invalid_credentials_returns_standard_error(ctx):
    r = APIClient().post("/api/v1/auth/login/", {"email": ctx.owner.email, "password": "errada"}, format="json")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "invalid_credentials"


def test_cookie_session_requires_csrf_for_unsafe_methods(ctx):
    c = APIClient(enforce_csrf_checks=True)
    r = c.post("/api/v1/auth/login/", {"email": ctx.owner.email, "password": "Senha@12345"}, format="json")
    assert r.status_code == 200
    assert c.get("/api/v1/auth/me/").status_code == 200
    # sem token CSRF: bloqueado
    r = c.post("/api/v1/services/", {"name": "Barba", "price": "30.00", "duration_minutes": 20}, format="json")
    assert r.status_code == 403
    # com token CSRF: permitido
    token = c.get("/api/v1/auth/csrf/").json()["csrfToken"]
    r = c.post("/api/v1/services/", {"name": "Barba", "price": "30.00", "duration_minutes": 20}, format="json",
               HTTP_X_CSRFTOKEN=token)
    assert r.status_code == 201, r.content


def test_token_endpoint_and_refresh_rotation(ctx):
    c = APIClient()
    r = c.post("/api/v1/auth/token/", {"email": ctx.owner.email, "password": "Senha@12345"}, format="json")
    assert r.status_code == 200
    access, refresh = r.json()["access"], r.json()["refresh"]
    assert c.get("/api/v1/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}").status_code == 200
    r2 = c.post("/api/v1/auth/refresh/", {"refresh": refresh}, format="json")
    assert r2.status_code == 200
    assert r2.json()["refresh"] != refresh
    # refresh antigo foi para a blacklist (rotação)
    assert c.post("/api/v1/auth/refresh/", {"refresh": refresh}, format="json").status_code == 401


def test_logout_clears_cookies(ctx):
    c = APIClient()
    c.post("/api/v1/auth/login/", {"email": ctx.owner.email, "password": "Senha@12345"}, format="json")
    r = c.post("/api/v1/auth/logout/")
    assert r.status_code == 204
    assert r.cookies[settings.AUTH_COOKIE_ACCESS].value == ""


def test_me_returns_active_tenant_permissions(owner_api, ctx):
    data = owner_api.get("/api/v1/auth/me/").json()
    assert data["active"]["tenant"]["slug"] == ctx.tenant.slug
    assert data["active"]["role"] == "owner"
    assert "team.manage" in data["active"]["permissions"]
    assert data["active"]["professional_id"] == str(ctx.professional.pk)


def test_unauthenticated_access_denied():
    r = APIClient().get("/api/v1/services/")
    assert r.status_code == 401
    assert "error" in r.json()


def test_client_ip_ignores_spoofed_forwarded_for(settings, rf):
    from apps.audit.services import client_ip

    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}
    req = rf.get("/", HTTP_X_FORWARDED_FOR="6.6.6.6, 203.0.113.9", REMOTE_ADDR="172.18.0.5")
    assert client_ip(req) == "203.0.113.9"
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "NUM_PROXIES": None}
    assert client_ip(req) == "172.18.0.5"


def test_throttled_response_has_friendly_message():
    from rest_framework.exceptions import Throttled

    from apps.core.exceptions import api_exception_handler

    r = api_exception_handler(Throttled(wait=14), {})
    assert r.status_code == 429
    assert r.data["error"]["message"] == "Muitas tentativas seguidas. Tente novamente em 14 segundos."
    assert r.data["error"]["details"] == {"retry_after": 14}
