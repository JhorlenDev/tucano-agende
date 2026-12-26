from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from apps.core.models import TenantModel
from apps.core.validators import tenant_upload_path, validate_image_upload


def _photo_path(instance, filename):
    return tenant_upload_path(instance, filename, "professionals")


class Professional(TenantModel):
    class CommissionType(models.TextChoices):
        NONE = "none", "Sem comissão"
        PERCENT = "percent", "Percentual"
        FIXED = "fixed", "Valor fixo por atendimento"

    membership = models.OneToOneField(
        "tenants.Membership", null=True, blank=True, on_delete=models.SET_NULL, related_name="professional"
    )
    name = models.CharField("nome", max_length=120)
    display_name = models.CharField("nome de exibição", max_length=60, blank=True)
    photo = models.ImageField(upload_to=_photo_path, blank=True, validators=[validate_image_upload])
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    specialties = models.CharField("especialidades", max_length=200, blank=True)
    bio = models.CharField(max_length=300, blank=True)
    commission_type = models.CharField(max_length=10, choices=CommissionType.choices, default=CommissionType.NONE)
    commission_value = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0"))]
    )
    is_active = models.BooleanField(default=True)
    accepts_online_booking = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "profissional"
        verbose_name_plural = "profissionais"
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint("tenant", Lower("name"), name="uniq_professional_name_per_tenant"),
        ]

    def __str__(self):
        return self.display_name or self.name

    @property
    def public_name(self) -> str:
        return self.display_name or self.name.split(" ")[0]

    def commission_for(self, amount: Decimal) -> Decimal:
        if self.commission_type == self.CommissionType.PERCENT:
            return (amount * self.commission_value / Decimal("100")).quantize(Decimal("0.01"))
        if self.commission_type == self.CommissionType.FIXED:
            return self.commission_value
        return Decimal("0.00")
