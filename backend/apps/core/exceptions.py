"""Formato padronizado de erros da API.

{
  "error": {"code": "validation_error", "message": "...", "details": {...}}
}
"""

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler


class BusinessRuleError(exceptions.APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "business_rule"
    default_detail = "Operação não permitida."

    def __init__(self, detail=None, code=None, status_code=None):
        if status_code:
            self.status_code = status_code
        super().__init__(detail, code)


class ConflictError(BusinessRuleError):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"
    default_detail = "Conflito com o estado atual."


class SubscriptionInactiveError(BusinessRuleError):
    status_code = status.HTTP_402_PAYMENT_REQUIRED
    default_code = "subscription_inactive"
    default_detail = "A assinatura deste estabelecimento não está ativa."


def _first_message(detail):
    if isinstance(detail, list) and detail:
        return _first_message(detail[0])
    if isinstance(detail, dict) and detail:
        return _first_message(next(iter(detail.values())))
    return str(detail)


def api_exception_handler(exc, context):
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    response = exception_handler(exc, context)
    if response is None:
        return None

    if isinstance(exc, exceptions.ValidationError):
        code = "validation_error"
        details = response.data
        message = _first_message(response.data)
    else:
        code = getattr(exc, "default_code", "error")
        if hasattr(exc, "get_codes"):
            codes = exc.get_codes()
            if isinstance(codes, str):
                code = codes
        details = None
        message = _first_message(response.data.get("detail", response.data)) if isinstance(
            response.data, dict
        ) else _first_message(response.data)

    if isinstance(exc, exceptions.Throttled):
        # A tradução padrão do DRF é truncada ("Pedido foi suprimido..."): mensagem própria e clara.
        wait = int(exc.wait or 0)
        message = (
            f"Muitas tentativas seguidas. Tente novamente em {wait} segundo{'s' if wait != 1 else ''}."
            if wait else "Muitas tentativas seguidas. Aguarde um instante e tente novamente."
        )
        details = {"retry_after": wait or None}

    response.data = {"error": {"code": code, "message": message, "details": details}}
    return response


def error_response(message: str, code: str = "error", http_status: int = 400, details=None) -> Response:
    return Response({"error": {"code": code, "message": message, "details": details}}, status=http_status)
