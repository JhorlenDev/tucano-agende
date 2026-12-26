from django.contrib import admin

from .models import Service, ServiceCategory

for model in (Service,ServiceCategory,):
    admin.site.register(model)
