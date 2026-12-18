from django.urls import path

from catalogue.api import views

app_name = 'catalogue'

urlpatterns = [
    path('', views.CatalogueVue.as_view(), name='catalogue'),
    path('soins/<slug:slug>/', views.SoinVue.as_view(), name='soin'),
    path('creneaux/', views.CreneauxVue.as_view(), name='creneaux'),
    path('estimation/', views.EstimationVue.as_view(), name='estimation'),
]
