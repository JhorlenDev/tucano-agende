from decimal import Decimal

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from apps.core.models import TenantModel
from apps.core.validators import tenant_upload_path, validate_image_upload


def _image_path(instance, filename):
    return tenant_upload_path(instance, filename, "services")


# Ícones de linha disponíveis para categorias (o frontend mapeia cada chave para um desenho).
CATEGORY_ICONS = [
    "scissors", "wind", "palette", "droplets", "sparkles", "hand", "footprints", "baby",
    "eye", "brush", "flower", "smile", "gem", "heart",
]


class ServiceCategory(TenantModel):
    name = models.CharField(max_length=60)
    icon = models.CharField("ícone", max_length=20, blank=True, choices=[(k, k) for k in CATEGORY_ICONS])
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "categoria de serviço"
        verbose_name_plural = "categorias de serviço"
        ordering = ["sort_order", "name"]
        constraints = [models.UniqueConstraint("tenant", Lower("name"), name="uniq_category_name_per_tenant")]

    def __str__(self):
        return self.name


class Service(TenantModel):
    category = models.ForeignKey(ServiceCategory, null=True, blank=True, on_delete=models.SET_NULL)
    name = models.CharField("nome", max_length=120)
    description = models.CharField("descrição", max_length=500, blank=True)
    price = models.DecimalField(
        "preço", max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0"))]
    )
    duration_minutes = models.PositiveIntegerField(
        "duração (min)", validators=[MinValueValidator(5), MaxValueValidator(12 * 60)]
    )
    buffer_before_minutes = models.PositiveIntegerField(default=0, validators=[MaxValueValidator(240)])
    buffer_after_minutes = models.PositiveIntegerField(default=0, validators=[MaxValueValidator(240)])
    image = models.ImageField(upload_to=_image_path, blank=True, validators=[validate_image_upload])
    professionals = models.ManyToManyField("professionals.Professional", related_name="services", blank=True)
    is_active = models.BooleanField(default=True)
    online_booking = models.BooleanField("disponível para agendamento online", default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "serviço"
        verbose_name_plural = "serviços"
        ordering = ["sort_order", "name"]
        constraints = [models.UniqueConstraint("tenant", Lower("name"), name="uniq_service_name_per_tenant")]

    def __str__(self):
        return self.name
