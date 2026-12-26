from django.contrib import admin

from .models import Professional

for model in (Professional,):
    admin.site.register(model)
