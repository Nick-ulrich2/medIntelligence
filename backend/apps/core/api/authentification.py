from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken


class JWTFacultatif(JWTAuthentication):
    """Connexion facultative : un jeton valide identifie l'utilisateur, un jeton expiré ou
    invalide est ignoré (la requête continue sans utilisateur connecté)."""

    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except (InvalidToken, AuthenticationFailed):
            return None


class JWTFacultatifSchema(SimpleJWTScheme):
    """Documentation de l'API : même schéma que le JWT habituel, mais facultatif."""

    target_class = JWTFacultatif
    name = 'jwtFacultatif'
    optional = True
