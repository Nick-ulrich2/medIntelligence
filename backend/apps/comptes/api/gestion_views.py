"""Back-office des clients (coordination) : retrouver un client qui appelle et voir sa fiche."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from comptes import selectors
from comptes.api.serializers import ProcheSerializer
from core.api.vues import VueGestion
from geo import selectors as geo_selectors
from geo.api.serializers import AdresseSerializer
from ordres import selectors as ordres_selectors
from ordres.api.serializers import CommandeSerializer

TAG = 'Back-office : clients'
NOMBRE_COMMANDES_FICHE = 20


class ClientSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    prenom = serializers.CharField()
    nom = serializers.CharField()
    telephone = serializers.CharField()
    email = serializers.EmailField()
    role = serializers.CharField()
    email_verifie = serializers.BooleanField()
    is_active = serializers.BooleanField()
    date_inscription = serializers.DateTimeField()


class ProcheFicheSerializer(ProcheSerializer):
    adresses = serializers.SerializerMethodField()

    def get_adresses(self, lien) -> list:
        return AdresseSerializer(geo_selectors.adresses_actives(lien.beneficiaire), many=True).data


class FicheClientSerializer(serializers.Serializer):
    compte = ClientSerializer()
    proches = ProcheFicheSerializer(many=True, help_text='« Moi-même » en premier, avec les adresses actives.')
    commandes = CommandeSerializer(many=True, help_text='Les 20 plus récentes.')


class PageClientsSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = ClientSerializer(many=True)


class Page(PageNumberPagination):
    page_size = 20


class ClientsVue(VueGestion):
    @extend_schema(
        parameters=[
            OpenApiParameter(
                'recherche', OpenApiTypes.STR, description="Nom, téléphone ou e-mail du compte, ou nom ou téléphone d'un proche."
            ),
            OpenApiParameter('page', OpenApiTypes.INT),
        ],
        responses=PageClientsSerializer,
        tags=[TAG],
        operation_id='gestion_clients_list',
    )
    def get(self, request):
        pagination = Page()
        page = pagination.paginate_queryset(selectors.clients(request.query_params.get('recherche', '')), request, view=self)
        return pagination.get_paginated_response(ClientSerializer(page, many=True).data)


class FicheClientVue(VueGestion):
    @extend_schema(responses=FicheClientSerializer, tags=[TAG])
    def get(self, request, pk):
        compte = selectors.client(pk)
        fiche = {
            'compte': compte,
            'proches': selectors.liens_proches(compte),
            'commandes': ordres_selectors.commandes_du_compte(compte)[:NOMBRE_COMMANDES_FICHE],
        }
        return Response(FicheClientSerializer(fiche).data)
