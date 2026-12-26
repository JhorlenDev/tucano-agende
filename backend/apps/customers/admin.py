from django.contrib import admin

from .models import Customer

for model in (Customer,):
    admin.site.register(model)
