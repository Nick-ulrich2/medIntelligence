from django.urls import path

from paiements.api import gestion_views, views

app_name = 'paiements'

urlpatterns = [
    path('', views.PaiementsVue.as_view(), name='paiements'),
    path('moyens/', views.MoyensVue.as_view(), name='moyens'),
    path('commandes/<int:commande_id>/payer/', views.PayerCommandeVue.as_view(), name='payer'),
    path('notifications/<slug:nom_fournisseur>/', views.NotificationVue.as_view(), name='notification'),
    path('simulateur/<uuid:reference>/', views.SimulationVue.as_view(), name='simulateur'),
    path('<uuid:reference>/', views.PaiementVue.as_view(), name='paiement'),
    # Back-office (coordination).
    path('gestion/paiements/', gestion_views.PaiementsGestionVue.as_view(), name='gestion-paiements'),
    path('gestion/paiements/<uuid:reference>/', gestion_views.PaiementGestionVue.as_view(), name='gestion-paiement'),
    path(
        'gestion/paiements/<uuid:reference>/encaisser/',
        gestion_views.EncaissementVue.as_view(),
        name='gestion-encaisser',
    ),
    path(
        'gestion/paiements/<uuid:reference>/rembourser/',
        gestion_views.RemboursementVue.as_view(),
        name='gestion-rembourser',
    ),
    path('gestion/notifications/', gestion_views.EvenementsVue.as_view(), name='gestion-notifications'),
]
