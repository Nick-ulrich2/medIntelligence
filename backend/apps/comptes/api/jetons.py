"""Jetons JWT du site : le jeton d'accès (15 min) va dans la réponse JSON, le jeton de
renouvellement (7 jours) dans un cookie illisible par le JavaScript."""

from django.conf import settings
from django.utils.translation import gettext_lazy as _
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from comptes.api.serializers import UtilisateurSerializer


class JetonInvalide(exceptions.AuthenticationFailed):
    default_detail = _('Votre session a expiré. Connectez-vous à nouveau.')
    default_code = 'session_expiree'


def _poser_cookie(response, jeton_renouvellement):
    response.set_cookie(
        value=str(jeton_renouvellement),
        max_age=int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds()),
        **settings.COOKIE_JETON_RENOUVELLEMENT,
    )


def effacer_cookie(response):
    reglages = settings.COOKIE_JETON_RENOUVELLEMENT
    response.delete_cookie(reglages['key'], path=reglages['path'], samesite=reglages['samesite'])


def reponse_connexion(utilisateur, statut=status.HTTP_200_OK):
    """Connecte l'utilisateur : jeton d'accès et profil dans la réponse, renouvellement en cookie."""
    renouvellement = RefreshToken.for_user(utilisateur)
    response = Response(
        {'acces': str(renouvellement.access_token), 'utilisateur': UtilisateurSerializer(utilisateur).data},
        status=statut,
    )
    _poser_cookie(response, renouvellement)
    return response


def jeton_du_cookie(request):
    return request.COOKIES.get(settings.COOKIE_JETON_RENOUVELLEMENT['key'], '')


def renouveler(request):
    """Nouveau jeton d'accès et nouveau jeton de renouvellement ; l'ancien passe sur liste noire."""
    serializer = TokenRefreshSerializer(data={'refresh': jeton_du_cookie(request)})
    try:
        serializer.is_valid(raise_exception=True)
    except Exception as erreur:
        # Cookie absent, jeton expiré ou sur liste noire, compte désactivé ou supprimé.
        raise JetonInvalide() from erreur
    response = Response({'acces': serializer.validated_data['access']})
    _poser_cookie(response, serializer.validated_data['refresh'])
    return response


def revoquer(jeton):
    """Met un jeton de renouvellement sur liste noire. Un jeton déjà invalide est ignoré."""
    try:
        RefreshToken(jeton).blacklist()
    except TokenError:
        pass


def deconnecter_partout(utilisateur):
    """Met sur liste noire tous les jetons de renouvellement de l'utilisateur.
    Les jetons d'accès déjà donnés restent valables au plus 15 minutes."""
    for jeton in OutstandingToken.objects.filter(user=utilisateur):
        BlacklistedToken.objects.get_or_create(token=jeton)
