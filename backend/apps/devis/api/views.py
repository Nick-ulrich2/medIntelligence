"""API publique des demandes de devis (US-129, US-130). Le suivi passera par le back-office."""

import logging

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response

from core.api.authentification import JWTFacultatif
from core.api.vues import VuePublique, VueSansConnexion, donnees_valides
from devis import services
from devis.api.serializers import DemandeDevisEntreeSerializer, DemandeDevisReponseSerializer, ListesDevisSerializer
from devis.models import DemandeDevis

logger = logging.getLogger(__name__)


def _choix(choices):
    return [{'code': code, 'libelle': str(libelle)} for code, libelle in choices]


class ChoixVue(VueSansConnexion):
    """Listes du formulaire, avec leurs libellés."""

    @extend_schema(responses=ListesDevisSerializer, tags=['Devis'])
    def get(self, request):
        return Response(
            {
                'types': _choix(DemandeDevis.Type.choices),
                'types_evenement': _choix(DemandeDevis.TypeEvenement.choices),
                'secteurs': _choix(DemandeDevis.Secteur.choices),
            }
        )


class DemandeDevisVue(VuePublique):
    """Formulaire public. Si le demandeur est connecté, la demande est reliée à son compte."""

    authentication_classes = [JWTFacultatif]
    throttle_scope = 'devis'

    @extend_schema(
        request=DemandeDevisEntreeSerializer, responses={201: DemandeDevisReponseSerializer}, tags=['Devis']
    )
    def post(self, request):
        donnees = donnees_valides(DemandeDevisEntreeSerializer, request)
        message = _('Demande reçue. Un accusé de réception vient de vous être envoyé par e-mail.')
        if donnees.pop('site_web', ''):
            # Champ piège rempli : un robot. On répond comme d'habitude, sans rien enregistrer.
            logger.info('Demande de devis ignorée (champ piège rempli).')
            return Response({'reference': None, 'message': str(message)}, status=status.HTTP_201_CREATED)
        compte = request.user if request.user.is_authenticated else None
        demande = services.soumettre_demande(compte=compte, **donnees)
        return Response({'reference': demande.reference, 'message': str(message)}, status=status.HTTP_201_CREATED)
