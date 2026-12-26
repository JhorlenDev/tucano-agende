from django.conf import settings
from django.contrib.auth import authenticate
from django.middleware.csrf import get_token
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.services import audit
from apps.core.exceptions import error_response

from .authentication import _enforce_csrf
from .serializers import ChangePasswordSerializer, LoginSerializer, RegisterSerializer, UserSerializer


def _set_auth_cookies(response, refresh: RefreshToken):
    common = {
        "httponly": True,
        "secure": settings.AUTH_COOKIE_SECURE,
        "samesite": settings.AUTH_COOKIE_SAMESITE,
        "domain": settings.AUTH_COOKIE_DOMAIN,
    }
    response.set_cookie(
        settings.AUTH_COOKIE_ACCESS,
        str(refresh.access_token),
        max_age=int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()),
        path="/",
        **common,
    )
    response.set_cookie(
        settings.AUTH_COOKIE_REFRESH,
        str(refresh),
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        path="/api/v1/auth/",
        **common,
    )


def _clear_auth_cookies(response):
    response.delete_cookie(settings.AUTH_COOKIE_ACCESS, path="/", domain=settings.AUTH_COOKIE_DOMAIN)
    response.delete_cookie(settings.AUTH_COOKIE_REFRESH, path="/api/v1/auth/", domain=settings.AUTH_COOKIE_DOMAIN)


class AuthThrottleMixin:
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class CsrfView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    @extend_schema(summary="Gera o cookie CSRF (web)", responses={200: None})
    def get(self, request):
        return Response({"csrfToken": get_token(request)})


class RegisterView(AuthThrottleMixin, APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    @extend_schema(summary="Cria conta de usuário (proprietário)", request=RegisterSerializer, responses=UserSerializer)
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        audit("user.register", request=request, actor=user, entity=user)
        response = Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)
        _set_auth_cookies(response, RefreshToken.for_user(user))
        return response


class LoginView(AuthThrottleMixin, APIView):
    """Login web: tokens em cookies HttpOnly."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    @extend_schema(summary="Login (web, cookies HttpOnly)", request=LoginSerializer, responses=UserSerializer)
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            request, email=serializer.validated_data["email"].lower(), password=serializer.validated_data["password"]
        )
        if user is None or not user.is_active:
            return error_response("E-mail ou senha inválidos.", "invalid_credentials", 401)
        response = Response(UserSerializer(user).data)
        _set_auth_cookies(response, RefreshToken.for_user(user))
        return response


class TokenView(AuthThrottleMixin, APIView):
    """Login para aplicativos (Flutter): tokens no corpo da resposta."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    @extend_schema(summary="Obter tokens JWT (apps)", request=LoginSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            request, email=serializer.validated_data["email"].lower(), password=serializer.validated_data["password"]
        )
        if user is None or not user.is_active:
            return error_response("E-mail ou senha inválidos.", "invalid_credentials", 401)
        refresh = RefreshToken.for_user(user)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh), "user": UserSerializer(user).data})


class RefreshView(AuthThrottleMixin, APIView):
    """Renova tokens (rotação + blacklist). Aceita refresh no corpo (apps) ou cookie (web)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = "user"

    @extend_schema(summary="Renovar tokens (rotação)", request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        body_token = request.data.get("refresh") if hasattr(request, "data") else None
        raw = body_token or request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if not raw:
            return error_response("Sessão expirada.", "not_authenticated", 401)
        if not body_token:
            _enforce_csrf(request)
        try:
            old = RefreshToken(raw)
            user_id = old[settings.SIMPLE_JWT["USER_ID_CLAIM"]]
            old.blacklist()
        except TokenError:
            response = error_response("Sessão expirada.", "not_authenticated", 401)
            _clear_auth_cookies(response)
            return response
        from .models import User

        user = User.objects.filter(pk=user_id, is_active=True).first()
        if user is None:
            return error_response("Sessão expirada.", "not_authenticated", 401)
        new = RefreshToken.for_user(user)
        if body_token:
            return Response({"access": str(new.access_token), "refresh": str(new)})
        response = Response({"detail": "ok"})
        _set_auth_cookies(response, new)
        return response


class LogoutView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    @extend_schema(summary="Encerrar sessão", request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        raw = request.data.get("refresh") or request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except TokenError:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_auth_cookies(response)
        return response


class MeView(APIView):
    @extend_schema(summary="Usuário autenticado, vínculos e permissões", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        from apps.core.tenancy import attach_tenant
        from apps.tenants.permissions import effective_permissions
        from apps.tenants.serializers import MembershipSummarySerializer, TenantSerializer

        membership = attach_tenant(request)
        data = {
            "user": UserSerializer(request.user).data,
            "memberships": MembershipSummarySerializer(
                request.user.memberships.filter(is_active=True, tenant__is_active=True).select_related("tenant"),
                many=True,
            ).data,
            "active": None,
        }
        if membership:
            from apps.subscriptions.serializers import subscription_summary

            professional = getattr(membership, "professional", None)
            data["active"] = {
                "membership_id": str(membership.pk),
                "role": membership.role,
                "permissions": effective_permissions(membership),
                "tenant": TenantSerializer(membership.tenant, context={"request": request}).data,
                "professional_id": str(professional.pk) if professional else None,
                "subscription": subscription_summary(membership.tenant),
            }
        return Response(data)

    @extend_schema(summary="Atualizar perfil", request=UserSerializer, responses=UserSerializer)
    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ChangePasswordView(APIView):
    @extend_schema(summary="Alterar senha", request=ChangePasswordSerializer, responses={204: None})
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save()
        audit("user.change_password", request=request, entity=request.user)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_auth_cookies(response)
        return response
