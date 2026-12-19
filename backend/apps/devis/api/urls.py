from django.urls import path

from devis.api import gestion_views, views

app_name = 'devis'

urlpatterns = [
    path('choix/', views.ChoixVue.as_view(), name='choix'),
    path('demandes/', views.DemandeDevisVue.as_view(), name='demandes'),
    # Back-office (coordination).
    path('gestion/demandes/', gestion_views.DemandesGestionVue.as_view(), name='gestion-demandes'),
    path('gestion/demandes/<int:pk>/', gestion_views.DemandeGestionVue.as_view(), name='gestion-demande'),
    path('gestion/demandes/<int:pk>/envoyer-devis/', gestion_views.EnvoiDevisVue.as_view(), name='gestion-envoyer-devis'),
    path('gestion/demandes/<int:pk>/gagnee/', gestion_views.GagneeVue.as_view(), name='gestion-gagnee'),
    path('gestion/demandes/<int:pk>/perdue/', gestion_views.PerdueVue.as_view(), name='gestion-perdue'),
]
