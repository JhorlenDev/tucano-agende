from django.urls import path
from rest_framework.routers import SimpleRouter

from . import public_views as pv
from .views import AppointmentViewSet

router = SimpleRouter()
router.register("appointments", AppointmentViewSet, basename="appointments")

public_urlpatterns = [
    path("<slug:slug>/", pv.PublicTenantView.as_view()),
    path("<slug:slug>/services/", pv.PublicServicesView.as_view()),
    path("<slug:slug>/professionals/", pv.PublicProfessionalsView.as_view()),
    path("<slug:slug>/availability/", pv.PublicAvailabilityView.as_view()),
    path("<slug:slug>/appointments/", pv.PublicBookingView.as_view()),
    path("<slug:slug>/appointments/<str:code>/", pv.PublicAppointmentView.as_view()),
    path("<slug:slug>/appointments/<str:code>/cancel/", pv.PublicCancelView.as_view()),
    path("<slug:slug>/appointments/<str:code>/deposit/report/", pv.PublicDepositReportView.as_view()),
    path("<slug:slug>/appointments/<str:code>/reschedule/", pv.PublicRescheduleView.as_view()),
    path("<slug:slug>/appointments/<str:code>/calendar.ics", pv.PublicCalendarView.as_view()),
]

urlpatterns = router.urls
