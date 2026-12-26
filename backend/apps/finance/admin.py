from django.contrib import admin

from .models import Expense, Payment

for model in (Payment,Expense,):
    admin.site.register(model)
