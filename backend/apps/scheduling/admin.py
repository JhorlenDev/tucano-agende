from django.contrib import admin

from .models import Holiday, TimeOff, WorkingHours

for model in (WorkingHours,TimeOff,Holiday,):
    admin.site.register(model)
