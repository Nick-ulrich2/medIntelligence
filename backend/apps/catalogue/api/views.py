"""API du catalogue (US-108) : consultation publique et estimation du prix."""

from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from catalogue import selectors, services
from catalogue.api.serializers import (
    CategorieSerializer,
    CreneauSerializer,
    EstimationEntreeSerializer,
    EstimationSerializer,
    SoinDetailSerializer,
)
from catalogue.tarification import CRENEAUX
from core.api.vues import VueSansConnexion, donnees_valides


class CatalogueVue(VueSansConnexion):
    """Tout le catalogue en une réponse : catégories visibles et leurs soins visibles."""

    @extend_schema(responses=CategorieSerializer(many=True), tags=['Catalogue'])
    def get(self, request):
        return Response(CategorieSerializer(selectors.categories_visibles(), many=True).data)


class SoinVue(VueSansConnexion):
    @extend_schema(responses=SoinDetailSerializer, tags=['Catalogue'])
    def get(self, request, slug):
        return Response(SoinDetailSerializer(selectors.soin_visible(slug)).data)


class CreneauxVue(VueSansConnexion):
    @extend_schema(responses=CreneauSerializer(many=True), tags=['Catalogue'])
    def get(self, request):
        creneaux = [{'heure_debut': heure, 'libelle': str(libelle)} for heure, libelle in CRENEAUX]
        return Response(CreneauSerializer(creneaux, many=True).data)


class EstimationVue(VueSansConnexion):
    """Prix exact d'un soin pour un quartier, un jour et un créneau, avant de commander."""

    @extend_schema(request=EstimationEntreeSerializer, responses=EstimationSerializer, tags=['Catalogue'])
    def post(self, request):
        donnees = donnees_valides(EstimationEntreeSerializer, request)
        prix = services.calculer_prix(donnees['soin'], donnees['quartier'], donnees['date'], donnees['heure_debut'])
        return Response(EstimationSerializer(prix).data)
