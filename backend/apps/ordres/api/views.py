"""API des commandes, côté patient (US-109, US-111). La coordination passera par le back-office."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.vues import donnees_valides
from ordres import selectors, services
from ordres.api.serializers import (
    AnnulationSerializer,
    CommandeDetailSerializer,
    CommandeEntreeSerializer,
    CommandeSerializer,
    PageCommandesSerializer,
    ReprogrammationSerializer,
)

PERIODES = ('a_venir', 'passees')


class PageDeCommandes(PageNumberPagination):
    page_size = 20


def _detail(compte, commande_id):
    return Response(CommandeDetailSerializer(selectors.commande_du_compte(compte, commande_id)).data)


class CommandesVue(APIView):
    @extend_schema(
        parameters=[
            OpenApiParameter('periode', OpenApiTypes.STR, enum=PERIODES, description='Vide : toutes les commandes.'),
            OpenApiParameter('page', OpenApiTypes.INT),
        ],
        responses=PageCommandesSerializer,
        tags=['Commandes'],
        operation_id='ordres_commandes_list',
    )
    def get(self, request):
        periode = request.query_params.get('periode') or None
        if periode not in (None, *PERIODES):
            raise ValidationError({'periode': ['Valeurs possibles : a_venir, passees.']}, code='invalid_choice')
        pagination = PageDeCommandes()
        page = pagination.paginate_queryset(selectors.commandes_du_compte(request.user, periode), request, view=self)
        return pagination.get_paginated_response(CommandeSerializer(page, many=True).data)

    @extend_schema(request=CommandeEntreeSerializer, responses={201: CommandeDetailSerializer}, tags=['Commandes'])
    def post(self, request):
        donnees = donnees_valides(CommandeEntreeSerializer, request, context={'request': request})
        commande = services.passer_commande(request.user, **donnees)
        reponse = _detail(request.user, commande.pk)
        reponse.status_code = status.HTTP_201_CREATED
        return reponse


class CommandeVue(APIView):
    @extend_schema(responses=CommandeDetailSerializer, tags=['Commandes'])
    def get(self, request, pk):
        return _detail(request.user, pk)


class AnnulationVue(APIView):
    @extend_schema(request=AnnulationSerializer, responses=CommandeDetailSerializer, tags=['Commandes'])
    def post(self, request, pk):
        commande = selectors.commande_du_compte(request.user, pk)
        services.annuler_par_client(commande, **donnees_valides(AnnulationSerializer, request))
        return _detail(request.user, pk)


class ReprogrammationVue(APIView):
    @extend_schema(
        request=ReprogrammationSerializer,
        responses=CommandeDetailSerializer,
        tags=['Commandes'],
        description=(
            'Seulement vers un créneau au même tarif. Un soignant déjà affecté est retiré : '
            'la commande revient à « confirmée ».'
        ),
    )
    def post(self, request, pk):
        commande = selectors.commande_du_compte(request.user, pk)
        services.reprogrammer_commande(commande, **donnees_valides(ReprogrammationSerializer, request))
        return _detail(request.user, pk)
