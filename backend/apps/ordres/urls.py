from django.urls import path

from . import views

app_name = 'ordres'

urlpatterns = [
    path('', views.index, name='index'),
]
