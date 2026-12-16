"""Format d'erreur unique de l'API, pour toutes les apps :

    {"erreurs": [{"champ": "telephone", "code": "unique", "message": "Ce numéro est déjà utilisé par un compte."}]}

« champ » vaut null pour une erreur générale. Le front affiche chaque message sous son champ.
"""

import math

from django.core.exceptions import NON_FIELD_ERRORS, ObjectDoesNotExist
from django.core.exceptions import ValidationError as ValidationErrorDjango
from django.utils.translation import gettext_lazy as _
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.views import exception_handler

CHAMPS_GENERAUX = {NON_FIELD_ERRORS, api_settings.NON_FIELD_ERRORS_KEY}


def erreur(champ, code, message):
    return {'champ': None if champ in CHAMPS_GENERAUX else champ, 'code': code, 'message': str(message)}


def _depuis_django(validation, champ=None):
    """Erreurs levées par les services et les modèles (django.core.exceptions.ValidationError)."""
    if hasattr(validation, 'error_dict'):
        return [
            erreur(nom, e.code or 'invalide', e.message % e.params if e.params else e.message)
            for nom, erreurs in validation.error_dict.items()
            for e in erreurs
        ]
    return [
        erreur(champ, e.code or 'invalide', e.message % e.params if e.params else e.message)
        for e in validation.error_list
    ]


def _depuis_drf(detail, champ=None):
    """Erreurs des serializers DRF : dictionnaires et listes de ErrorDetail, éventuellement imbriqués."""
    if isinstance(detail, dict):
        resultat = []
        for nom, valeur in detail.items():
            nom_complet = nom if champ is None or nom in CHAMPS_GENERAUX else f'{champ}.{nom}'
            resultat.extend(_depuis_drf(valeur, nom_complet))
        return resultat
    if isinstance(detail, list):
        return [e for element in detail for e in _depuis_drf(element, champ)]
    return [erreur(champ, getattr(detail, 'code', None) or 'invalide', detail)]


def gestionnaire_erreurs(exc, context):
    if isinstance(exc, ValidationErrorDjango):
        return Response({'erreurs': _depuis_django(exc)}, status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, ObjectDoesNotExist):
        exc = exceptions.NotFound()

    response = exception_handler(exc, context)
    if response is None:
        # Erreur imprévue : Django renvoie une erreur 500 et l'enregistre dans les journaux.
        return None

    if isinstance(exc, exceptions.ValidationError):
        erreurs = _depuis_drf(exc.detail)
    elif isinstance(exc, exceptions.Throttled):
        secondes = math.ceil(exc.wait) if exc.wait else 60
        message = _('Trop de tentatives. Réessayez dans %(secondes)s secondes.') % {'secondes': secondes}
        erreurs = [erreur(None, 'trop_de_tentatives', message)]
    else:
        detail = exc.detail if isinstance(exc, exceptions.APIException) else str(exc)
        code = getattr(detail, 'code', None) or getattr(exc, 'default_code', 'erreur')
        erreurs = [erreur(None, code, MESSAGES.get(code, detail))]
    response.data = {'erreurs': erreurs}
    return response


# Messages en français pour les erreurs courantes de DRF.
MESSAGES = {
    'not_authenticated': _('Connectez-vous pour continuer.'),
    'authentication_failed': _('Votre session a expiré. Connectez-vous à nouveau.'),
    'token_not_valid': _('Votre session a expiré. Connectez-vous à nouveau.'),
    'permission_denied': _("Vous n'avez pas accès à cette action."),
    'not_found': _('Élément introuvable.'),
    'method_not_allowed': _('Action non disponible.'),
    'parse_error': _('Requête mal formée.'),
}
