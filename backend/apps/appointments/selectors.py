from .models import Appointment


def professional_of(membership):
    return getattr(membership, "professional", None) if membership else None


def can_view_all(membership) -> bool:
    return membership is not None and membership.has_perm("agenda.view_all")


def visible_appointments(request):
    """Agendamentos visíveis ao usuário: todos (com permissão) ou só os próprios."""
    qs = Appointment.objects.filter(tenant=request.tenant)
    membership = request.membership
    if can_view_all(membership):
        return qs
    prof = professional_of(membership)
    return qs.filter(professional=prof) if prof else qs.none()
