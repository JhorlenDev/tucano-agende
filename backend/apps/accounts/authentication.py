from django.conf import settings
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck
from rest_framework_simplejwt.authentication import JWTAuthentication


def _enforce_csrf(request):
    def dummy_get_response(_request):
        return None

    check = CSRFCheck(dummy_get_response)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF falhou: {reason}")


class CookieOrHeaderJWTAuthentication(JWTAuthentication):
    """Aceita `Authorization: Bearer` (apps) ou cookie HttpOnly (web).

    Quando o token vem do cookie, métodos inseguros exigem o cabeçalho X-CSRFToken.
    """

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            from_cookie = False
        else:
            raw_token = request.COOKIES.get(settings.AUTH_COOKIE_ACCESS)
            from_cookie = True
        if not raw_token:
            return None
        validated = self.get_validated_token(raw_token)
        user = self.get_user(validated)
        if from_cookie and request.method not in ("GET", "HEAD", "OPTIONS"):
            _enforce_csrf(request)
        return user, validated
