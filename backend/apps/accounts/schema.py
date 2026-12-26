from drf_spectacular.extensions import OpenApiAuthenticationExtension


class CookieOrHeaderJWTScheme(OpenApiAuthenticationExtension):
    target_class = "apps.accounts.authentication.CookieOrHeaderJWTAuthentication"
    name = "jwtAuth"

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
            "description": "Apps: `Authorization: Bearer <token>`. Web: cookie HttpOnly `ta_access` + cabeçalho X-CSRFToken.",
        }
