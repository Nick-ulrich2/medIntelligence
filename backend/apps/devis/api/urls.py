from django.urls import path

from . import views

app_name = 'devis'

urlpatterns = [
    path('', views.index, name='index'),
]
