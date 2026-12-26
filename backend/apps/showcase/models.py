"""Conteúdo da página exclusiva do estabelecimento: portfólio de fotos e avaliações de clientes.

Avaliações só podem ser feitas por quem teve um atendimento finalizado (uma por agendamento).
Não há listagem entre estabelecimentos: tudo é acessado pelo slug do próprio negócio.
"""

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.models import TenantModel
from apps.core.validators import tenant_upload_path, validate_image_upload


def _portfolio_path(instance, filename):
    return tenant_upload_path(instance, filename, "portfolio")


class PortfolioPhoto(TenantModel):
    image = models.ImageField("foto", upload_to=_portfolio_path, validators=[validate_image_upload])
    caption = models.CharField("legenda", max_length=140, blank=True)
    professional = models.ForeignKey(
        "professionals.Professional", on_delete=models.SET_NULL, null=True, blank=True, related_name="portfolio_photos"
    )
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "-created_at"]
        verbose_name = "foto do portfólio"
        verbose_name_plural = "fotos do portfólio"

    def __str__(self):
        return self.caption or f"Foto {self.pk}"


class Review(TenantModel):
    appointment = models.OneToOneField("appointments.Appointment", on_delete=models.CASCADE, related_name="review")
    rating = models.PositiveSmallIntegerField("nota", validators=[MinValueValidator(1), MaxValueValidator(5)])
    comment = models.TextField("comentário", max_length=600, blank=True)
    is_published = models.BooleanField("publicada", default=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "avaliação"
        verbose_name_plural = "avaliações"
        constraints = [
            models.CheckConstraint(condition=models.Q(rating__gte=1, rating__lte=5), name="review_rating_1_5"),
        ]

    def __str__(self):
        return f"{self.rating}★ · {self.appointment.code}"
