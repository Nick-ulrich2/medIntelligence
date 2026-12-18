from django.urls import path

from ordres.api import views

app_name = 'ordres'

urlpatterns = [
    path('commandes/', views.CommandesVue.as_view(), name='commandes'),
    path('commandes/<int:pk>/', views.CommandeVue.as_view(), name='commande'),
    path('commandes/<int:pk>/annuler/', views.AnnulationVue.as_view(), name='annuler'),
    path('commandes/<int:pk>/reprogrammer/', views.ReprogrammationVue.as_view(), name='reprogrammer'),
]
