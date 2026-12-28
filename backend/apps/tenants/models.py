from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models

from apps.core.models import TenantModel, TimeStampedModel
from apps.core.validators import tenant_upload_path, validate_image_upload

slug_validator = RegexValidator(
    r"^[a-z0-9](?:[a-z0-9-]{1,58})[a-z0-9]$", "Use apenas letras minúsculas, números e hífens (3 a 60)."
)
color_validator = RegexValidator(r"^#[0-9a-fA-F]{6}$", "Cor no formato #RRGGBB.")

RESERVED_SLUGS = {
    "admin", "api", "painel", "plataforma", "agendar", "entrar", "criar-conta", "onboarding",
    "static", "media", "tucano", "tucanodev", "suporte", "privacidade", "termos", "www",
}


def _logo_path(instance, filename):
    return tenant_upload_path(instance, filename, "branding")


class Segment(models.TextChoices):
    BARBERSHOP = "barbershop", "Barbearia"
    SALON = "salon", "Salão de beleza"
    NAILS = "nails", "Nail designer / Manicure"
    MAKEUP = "makeup", "Maquiagem"
    BROWS = "brows", "Design de sobrancelhas"
    AESTHETICS = "aesthetics", "Estética"
    OTHER = "other", "Outro"


class Tenant(TimeStampedModel):
    class Mode(models.TextChoices):
        SOLO = "solo", "Trabalho sozinho(a)"
        TEAM = "team", "Tenho equipe"

    name = models.CharField("nome", max_length=120)
    slug = models.SlugField("slug", max_length=60, unique=True, validators=[slug_validator])
    segment = models.CharField("segmento", max_length=20, choices=Segment.choices, default=Segment.OTHER)
    operation_mode = models.CharField(max_length=10, choices=Mode.choices, default=Mode.SOLO)
    description = models.TextField("descrição", blank=True, max_length=600)
    logo = models.ImageField(upload_to=_logo_path, blank=True, validators=[validate_image_upload])
    cover = models.ImageField(upload_to=_logo_path, blank=True, validators=[validate_image_upload])
    primary_color = models.CharField(max_length=7, default="#059669", validators=[color_validator])
    phone = models.CharField(max_length=20, blank=True)
    whatsapp = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    instagram = models.CharField(max_length=60, blank=True)
    facebook = models.CharField(max_length=120, blank=True)
    tiktok = models.CharField(max_length=60, blank=True)
    website = models.URLField("site", max_length=200, blank=True)
    address_line = models.CharField("endereço", max_length=200, blank=True)
    address_city = models.CharField("cidade", max_length=80, blank=True)
    address_state = models.CharField("UF", max_length=2, blank=True)
    address_zip = models.CharField("CEP", max_length=9, blank=True)
    timezone = models.CharField("fuso horário", max_length=64, default="America/Sao_Paulo")
    is_active = models.BooleanField("ativo", default=True)
    onboarding_completed = models.BooleanField(default=False)
    public_page_enabled = models.BooleanField("página pública ativa", default=True)

    class Meta:
        verbose_name = "estabelecimento"
        verbose_name_plural = "estabelecimentos"
        ordering = ["name"]

    def __str__(self):
        return self.name

    @property
    def public_url(self) -> str:
        return f"{settings.PUBLIC_APP_URL.rstrip('/')}/agendar/{self.slug}"


class BookingSettings(TimeStampedModel):
    """Regras de agendamento configuráveis por estabelecimento."""

    SLOT_CHOICES = [(m, f"{m} min") for m in (5, 10, 15, 20, 30, 60)]

    tenant = models.OneToOneField(Tenant, on_delete=models.CASCADE, related_name="booking_settings")
    slot_interval_minutes = models.PositiveSmallIntegerField(default=30, choices=SLOT_CHOICES)
    min_advance_minutes = models.PositiveIntegerField(default=60, validators=[MaxValueValidator(60 * 24 * 30)])
    max_days_ahead = models.PositiveSmallIntegerField(
        default=30, validators=[MinValueValidator(1), MaxValueValidator(365)]
    )
    late_tolerance_minutes = models.PositiveSmallIntegerField(default=15, validators=[MaxValueValidator(240)])
    cancellation_min_hours = models.PositiveSmallIntegerField(
        "antecedência mínima para cliente cancelar/remarcar (h)", default=2
    )
    allow_customer_cancel = models.BooleanField(default=True)
    allow_customer_reschedule = models.BooleanField(default=True)
    require_manual_confirmation = models.BooleanField(
        "exigir confirmação manual dos agendamentos online", default=False
    )
    allow_any_professional = models.BooleanField("permitir 'qualquer profissional'", default=True)
    booking_notice = models.CharField("aviso na página pública", max_length=300, blank=True)

    # Sinal via Pix (agendamentos pela página pública). A conferência é feita pelo estabelecimento.
    deposit_enabled = models.BooleanField("cobrar sinal no agendamento online", default=False)
    deposit_percent = models.PositiveSmallIntegerField(
        "porcentagem do sinal", default=30, validators=[MinValueValidator(5), MaxValueValidator(100)]
    )
    deposit_hold_minutes = models.PositiveSmallIntegerField(
        "prazo para pagar o sinal (min)", default=15, validators=[MinValueValidator(5), MaxValueValidator(120)]
    )
    pix_key_type = models.CharField("tipo da chave Pix", max_length=8, blank=True,
                                    choices=[("cpf", "CPF"), ("cnpj", "CNPJ"), ("phone", "Celular"),
                                             ("email", "E-mail"), ("random", "Chave aleatória")])
    pix_key = models.CharField("chave Pix", max_length=77, blank=True)
    pix_holder_name = models.CharField("nome do titular da conta", max_length=60, blank=True)
    pix_city = models.CharField("cidade do titular", max_length=40, blank=True)

    class Meta:
        verbose_name = "regras de agendamento"

    @property
    def deposit_active(self) -> bool:
        return bool(self.deposit_enabled and self.pix_key and self.pix_key_type and self.pix_holder_name and self.pix_city)


class BusinessHours(TenantModel):
    """Horário de funcionamento. Vários intervalos por dia são permitidos (ex.: manhã e tarde)."""

    weekday = models.PositiveSmallIntegerField(validators=[MaxValueValidator(6)], help_text="0=segunda ... 6=domingo")
    start_time = models.TimeField()
    end_time = models.TimeField()

    class Meta:
        verbose_name = "horário de funcionamento"
        verbose_name_plural = "horários de funcionamento"
        ordering = ["weekday", "start_time"]
        constraints = [
            models.CheckConstraint(condition=models.Q(end_time__gt=models.F("start_time")), name="bh_end_after_start")
        ]


class Role(models.TextChoices):
    OWNER = "owner", "Proprietário"
    PROFESSIONAL = "professional", "Profissional"
    RECEPTIONIST = "receptionist", "Recepcionista"


class Membership(TimeStampedModel):
    """Vínculo de um usuário com um estabelecimento."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships")
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=20, choices=Role.choices)
    permissions = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "vínculo"
        constraints = [models.UniqueConstraint(fields=["user", "tenant"], name="uniq_membership_user_tenant")]

    def __str__(self):
        return f"{self.user} @ {self.tenant} ({self.role})"

    def has_perm(self, code: str) -> bool:
        from .permissions import membership_has_perm

        return membership_has_perm(self, code)

