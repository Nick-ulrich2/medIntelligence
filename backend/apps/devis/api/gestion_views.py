"""Back-office des demandes de devis (coordination)."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from core.api.vues import VueGestion, donnees_valides
from devis import selectors, services
from devis.api.gestion_serializers import (
    DemandeDevisDetailSerializer,
    DemandeDevisSerializer,
    EnvoiDevisSerializer,
    PageDemandesSerializer,
    PerteSerializer,
    SaisieDemandeSerializer,
)
from devis.models import DemandeDevis

TAG = 'Back-office : devis'


class Page(PageNumberPagination):
    page_size = 20


def _detail(demande_id, statut=status.HTTP_200_OK):
    return Response(DemandeDevisDetailSerializer(selectors.demande(demande_id)).data, status=statut)


class DemandesGestionVue(VueGestion):
    @extend_schema(
        parameters=[
            OpenApiParameter('statut', OpenApiTypes.STR, description='Un ou plusieurs statuts, séparés par des virgules.'),
            OpenApiParameter('type', OpenApiTypes.STR, enum=DemandeDevis.Type.values),
            OpenApiParameter('recherche', OpenApiTypes.STR, description='Référence, organisation, contact, téléphone, e-mail.'),
            OpenApiParameter('page', OpenApiTypes.INT),
        ],
        responses=PageDemandesSerializer,
        tags=[TAG],
        operation_id='gestion_devis_list',
    )
    def get(self, request):
        parametres = request.query_params
        statuts = [s for s in parametres.get('statut', '').split(',') if s]
        if set(statuts) - set(DemandeDevis.Statut.values):
            raise ValidationError({'statut': ['Statut inconnu.']}, code='invalid_choice')
        type_demande = parametres.get('type') or None
        if type_demande and type_demande not in DemandeDevis.Type.values:
            raise ValidationError({'type': ['Type inconnu.']}, code='invalid_choice')
        demandes = selectors.demandes(statuts=statuts, type_demande=type_demande, recherche=parametres.get('recherche', ''))
        pagination = Page()
        page = pagination.paginate_queryset(demandes, request, view=self)
        return pagination.get_paginated_response(DemandeDevisSerializer(page, many=True).data)

    @extend_schema(
        request=SaisieDemandeSerializer,
        responses={201: DemandeDevisDetailSerializer},
        tags=[TAG],
        description="Demande reçue par téléphone, WhatsApp ou e-mail. L'accusé de réception part au demandeur.",
    )
    def post(self, request):
        donnees = donnees_valides(SaisieDemandeSerializer, request)
        demande = services.soumettre_demande(auteur=request.user, **donnees)
        return _detail(demande.pk, status.HTTP_201_CREATED)


class DemandeGestionVue(VueGestion):
    @extend_schema(responses=DemandeDevisDetailSerializer, tags=[TAG])
    def get(self, request, pk):
        return _detail(pk)


class EnvoiDevisVue(VueGestion):
    @extend_schema(
        request=EnvoiDevisSerializer,
        responses=DemandeDevisDetailSerializer,
        tags=[TAG],
        description='Devis envoyé par la coordinatrice. Un nouvel envoi remplace le montant (devis révisé).',
    )
    def post(self, request, pk):
        demande = selectors.demande(pk)
        services.envoyer_devis(demande, auteur=request.user, **donnees_valides(EnvoiDevisSerializer, request))
        return _detail(pk)


class GagneeVue(VueGestion):
    @extend_schema(request=None, responses=DemandeDevisDetailSerializer, tags=[TAG])
    def post(self, request, pk):
        services.marquer_gagnee(selectors.demande(pk), auteur=request.user)
        return _detail(pk)


class PerdueVue(VueGestion):
    @extend_schema(request=PerteSerializer, responses=DemandeDevisDetailSerializer, tags=[TAG])
    def post(self, request, pk):
        demande = selectors.demande(pk)
        services.marquer_perdue(demande, auteur=request.user, **donnees_valides(PerteSerializer, request))
        return _detail(pk)
