from django.db import models

from apps.core.models import TenantModel
from apps.core.utils import normalize_phone


class Customer(TenantModel):
    name = models.CharField("nome", max_length=120)
    phone = models.CharField("telefone", max_length=20)
    phone_normalized = models.CharField(max_length=20, editable=False, db_index=True)
    email = models.EmailField(blank=True)
    birthday = models.DateField(null=True, blank=True)
    notes = models.TextField("observações", blank=True, max_length=2000)
    marketing_opt_in = models.BooleanField(default=False)
    anonymized_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "cliente"
        verbose_name_plural = "clientes"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "phone_normalized"], name="uniq_customer_phone_per_tenant")
        ]

    def save(self, *args, **kwargs):
        self.phone_normalized = normalize_phone(self.phone)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name
