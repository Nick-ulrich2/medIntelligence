from django.urls import path

from comptes.api import gestion_views, views

app_name = 'comptes'

urlpatterns = [
    path('inscription/', views.InscriptionVue.as_view(), name='inscription'),
    path('verification/', views.VerificationVue.as_view(), name='verification'),
    path('verification/renvoyer/', views.RenvoiCodeVerificationVue.as_view(), name='verification-renvoyer'),
    path('connexion/', views.ConnexionVue.as_view(), name='connexion'),
    path('connexion/code/demander/', views.DemandeCodeConnexionVue.as_view(), name='connexion-code-demander'),
    path('connexion/code/', views.ConnexionParCodeVue.as_view(), name='connexion-code'),
    path('jeton/renouveler/', views.RenouvellementJetonVue.as_view(), name='jeton-renouveler'),
    path('deconnexion/', views.DeconnexionVue.as_view(), name='deconnexion'),
    path('mot-de-passe/oublie/', views.MotDePasseOublieVue.as_view(), name='mot-de-passe-oublie'),
    path('mot-de-passe/reinitialiser/', views.ReinitialisationVue.as_view(), name='mot-de-passe-reinitialiser'),
    path('mot-de-passe/changer/', views.ChangementMotDePasseVue.as_view(), name='mot-de-passe-changer'),
    path('moi/', views.ProfilVue.as_view(), name='moi'),
    path('proches/', views.ProchesVue.as_view(), name='proches'),
    path('proches/<int:pk>/', views.ProcheVue.as_view(), name='proche'),
    path(
        'consentements/donnees-sante/',
        views.ConsentementDonneesSanteVue.as_view(),
        name='consentement-donnees-sante',
    ),
    # Back-office (coordination).
    path('gestion/clients/', gestion_views.ClientsVue.as_view(), name='gestion-clients'),
    path('gestion/clients/<int:pk>/', gestion_views.FicheClientVue.as_view(), name='gestion-client'),
]
