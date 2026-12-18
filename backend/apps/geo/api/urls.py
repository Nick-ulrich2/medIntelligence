from django.urls import path

from geo.api import views

app_name = 'geo'

urlpatterns = [
    path('quartiers/', views.QuartiersVue.as_view(), name='quartiers'),
    path('beneficiaires/<int:beneficiaire_id>/adresses/', views.AdressesVue.as_view(), name='adresses'),
    path('adresses/<int:pk>/', views.AdresseVue.as_view(), name='adresse'),
]
