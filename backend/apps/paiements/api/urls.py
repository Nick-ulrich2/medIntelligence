from django.urls import path

from paiements.api import views

app_name = 'paiements'

urlpatterns = [
    path('', views.PaiementsVue.as_view(), name='paiements'),
    path('moyens/', views.MoyensVue.as_view(), name='moyens'),
    path('commandes/<int:commande_id>/payer/', views.PayerCommandeVue.as_view(), name='payer'),
    path('notifications/<slug:nom_fournisseur>/', views.NotificationVue.as_view(), name='notification'),
    path('simulateur/<uuid:reference>/', views.SimulationVue.as_view(), name='simulateur'),
    path('<uuid:reference>/', views.PaiementVue.as_view(), name='paiement'),
]
