"""Classes de base des vues de l'API, partagées par toutes les apps."""

from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from core.permissions import EstCoordination


class VueSansConnexion(APIView):
    """Route accessible sans être connecté. Un jeton d'accès expiré envoyé par erreur est ignoré,
    et une session expirée répond bien « 401 » (et non « 403 »)."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get_authenticate_header(self, request):
        return 'Bearer realm="api"'


class VuePublique(VueSansConnexion):
    """Route accessible sans être connecté, limitée par adresse IP."""

    throttle_classes = [ScopedRateThrottle]


def donnees_valides(serializer_class, request, **options):
    """Vérifie le corps de la requête avec le serializer et renvoie les données validées."""
    serializer = serializer_class(data=request.data, **options)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


class VueGestion(APIView):
    """Route du back-office : coordinatrices et administrateurs connectés seulement."""

    permission_classes = [IsAuthenticated, EstCoordination]


def booleen(valeur):
    """Paramètre d'adresse « true » / « false » (None s'il est absent ou vide)."""
    if valeur in (None, ''):
        return None
    return str(valeur).lower() in {'1', 'true', 'oui', 'yes'}
