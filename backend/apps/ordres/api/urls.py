from django.urls import path

from ordres.api import gestion_views, views

app_name = 'ordres'

urlpatterns = [
    path('commandes/', views.CommandesVue.as_view(), name='commandes'),
    path('commandes/<int:pk>/', views.CommandeVue.as_view(), name='commande'),
    path('commandes/<int:pk>/annuler/', views.AnnulationVue.as_view(), name='annuler'),
    path('commandes/<int:pk>/reprogrammer/', views.ReprogrammationVue.as_view(), name='reprogrammer'),
    # Back-office (coordination).
    path('gestion/commandes/', gestion_views.CommandesGestionVue.as_view(), name='gestion-commandes'),
    path('gestion/commandes/<int:pk>/', gestion_views.CommandeGestionVue.as_view(), name='gestion-commande'),
    path('gestion/commandes/<int:pk>/affecter/', gestion_views.AffectationVue.as_view(), name='gestion-affecter'),
    path('gestion/commandes/<int:pk>/demarrer/', gestion_views.DemarrageVue.as_view(), name='gestion-demarrer'),
    path('gestion/commandes/<int:pk>/terminer/', gestion_views.FinVue.as_view(), name='gestion-terminer'),
    path('gestion/commandes/<int:pk>/annuler/', gestion_views.AnnulationGestionVue.as_view(), name='gestion-annuler'),
    path(
        'gestion/commandes/<int:pk>/reprogrammer/',
        gestion_views.ReprogrammationGestionVue.as_view(),
        name='gestion-reprogrammer',
    ),
    path('gestion/commandes/<int:pk>/urgence/', gestion_views.UrgenceVue.as_view(), name='gestion-urgence'),
    path('gestion/soignants/', gestion_views.SoignantsVue.as_view(), name='gestion-soignants'),
    path('gestion/soignants/<int:pk>/', gestion_views.SoignantVue.as_view(), name='gestion-soignant'),
    path('gestion/tableau-de-bord/', gestion_views.TableauDeBordVue.as_view(), name='gestion-tableau-de-bord'),
]
