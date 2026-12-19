"""Back-office des paiements (coordination) : encaissements, remboursements, notifications en erreur."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from core.api.vues import VueGestion, booleen, donnees_valides
from paiements import selectors, services
from paiements.api.gestion_serializers import (
    EncaissementSerializer,
    EvenementSerializer,
    PageEvenementsSerializer,
    PagePaiementsGestionSerializer,
    PaiementGestionSerializer,
    RemboursementSerializer,
)
from paiements.models import Paiement

TAG = 'Back-office : paiements'


class Page(PageNumberPagination):
    page_size = 20


def _paiement(reference):
    return selectors.paiements_gestion().get(reference=reference)


class PaiementsGestionVue(VueGestion):
    @extend_schema(
        parameters=[
            OpenApiParameter('statut', OpenApiTypes.STR, description='Un ou plusieurs statuts, séparés par des virgules.'),
            OpenApiParameter('moyen', OpenApiTypes.STR, enum=Paiement.Moyen.values),
            OpenApiParameter('recherche', OpenApiTypes.STR, description='Référence de commande, numéro du payeur…'),
            OpenApiParameter('page', OpenApiTypes.INT),
        ],
        responses=PagePaiementsGestionSerializer,
        tags=[TAG],
        operation_id='gestion_paiements_list',
    )
    def get(self, request):
        parametres = request.query_params
        statuts = [s for s in parametres.get('statut', '').split(',') if s]
        if set(statuts) - set(Paiement.Statut.values):
            raise ValidationError({'statut': ['Statut inconnu.']}, code='invalid_choice')
        moyen = parametres.get('moyen') or None
        if moyen and moyen not in Paiement.Moyen.values:
            raise ValidationError({'moyen': ['Moyen inconnu.']}, code='invalid_choice')
        paiements = selectors.paiements_gestion(statuts=statuts, moyen=moyen, recherche=parametres.get('recherche', ''))
        pagination = Page()
        page = pagination.paginate_queryset(paiements, request, view=self)
        return pagination.get_paginated_response(PaiementGestionSerializer(page, many=True).data)


class PaiementGestionVue(VueGestion):
    @extend_schema(responses=PaiementGestionSerializer, tags=[TAG])
    def get(self, request, reference):
        return Response(PaiementGestionSerializer(_paiement(reference)).data)


class EncaissementVue(VueGestion):
    @extend_schema(
        request=EncaissementSerializer,
        responses=PaiementGestionSerializer,
        tags=[TAG],
        description='Paiement à la visite reçu (espèces ou Mobile Money), une fois le soignant affecté.',
    )
    def post(self, request, reference):
        paiement = _paiement(reference)
        donnees = donnees_valides(EncaissementSerializer, request)
        services.marquer_encaisse(paiement, auteur=request.user, **donnees)
        return Response(PaiementGestionSerializer(_paiement(reference)).data)


class RemboursementVue(VueGestion):
    @extend_schema(
        request=RemboursementSerializer,
        responses=PaiementGestionSerializer,
        tags=[TAG],
        description='Remboursement fait à la main hors de la plateforme, puis enregistré ici.',
    )
    def post(self, request, reference):
        paiement = _paiement(reference)
        donnees = donnees_valides(RemboursementSerializer, request)
        services.enregistrer_remboursement(paiement, auteur=request.user, **donnees)
        return Response(PaiementGestionSerializer(_paiement(reference)).data)


class EvenementsVue(VueGestion):
    @extend_schema(
        parameters=[
            OpenApiParameter('tous', OpenApiTypes.BOOL, description='Par défaut : seulement les messages à vérifier.'),
            OpenApiParameter('page', OpenApiTypes.INT),
        ],
        responses=PageEvenementsSerializer,
        tags=[TAG],
        operation_id='gestion_notifications_list',
    )
    def get(self, request):
        evenements = selectors.evenements_gestion(a_verifier=not booleen(request.query_params.get('tous')))
        pagination = Page()
        page = pagination.paginate_queryset(evenements, request, view=self)
        return pagination.get_paginated_response(EvenementSerializer(page, many=True).data)
