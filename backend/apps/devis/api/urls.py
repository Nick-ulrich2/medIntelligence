from django.urls import path

from devis.api import views

app_name = 'devis'

urlpatterns = [
    path('choix/', views.ChoixVue.as_view(), name='choix'),
    path('demandes/', views.DemandeDevisVue.as_view(), name='demandes'),
]
