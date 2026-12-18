"""API de geo : liste des quartiers (publique) et carnet d'adresses des bénéficiaires (US-109)."""

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.vues import VueSansConnexion, donnees_valides
from geo import selectors, services
from geo.api.serializers import AdresseEntreeSerializer, AdresseSerializer, QuartierSerializer


class QuartiersVue(VueSansConnexion):
    """Les quartiers de la liste, desservis ou non, avec leurs frais de déplacement."""

    @extend_schema(responses=QuartierSerializer(many=True), tags=['Quartiers'])
    def get(self, request):
        return Response(QuartierSerializer(selectors.quartiers(), many=True).data)


class AdressesVue(APIView):
    """Carnet d'adresses d'un bénéficiaire dont l'utilisateur est aidant (« moi-même » compris)."""

    @extend_schema(responses=AdresseSerializer(many=True), tags=['Adresses'])
    def get(self, request, beneficiaire_id):
        beneficiaire = selectors.beneficiaire_de(request.user, beneficiaire_id)
        return Response(AdresseSerializer(selectors.adresses_actives(beneficiaire), many=True).data)

    @extend_schema(request=AdresseEntreeSerializer, responses={201: AdresseSerializer}, tags=['Adresses'])
    def post(self, request, beneficiaire_id):
        beneficiaire = selectors.beneficiaire_de(request.user, beneficiaire_id)
        adresse = services.ajouter_adresse(beneficiaire, **donnees_valides(AdresseEntreeSerializer, request))
        return Response(AdresseSerializer(adresse).data, status=status.HTTP_201_CREATED)


class AdresseVue(APIView):
    @extend_schema(responses=AdresseSerializer, tags=['Adresses'])
    def get(self, request, pk):
        return Response(AdresseSerializer(selectors.adresse_de(request.user, pk)).data)

    @extend_schema(
        request=AdresseEntreeSerializer,
        responses=AdresseSerializer,
        tags=['Adresses'],
        description=(
            "Si une commande a déjà utilisé cette adresse, elle est archivée et une nouvelle adresse "
            "est créée avec les modifications : la réponse porte alors un nouvel id."
        ),
    )
    def patch(self, request, pk):
        adresse = selectors.adresse_de(request.user, pk)
        donnees = donnees_valides(AdresseEntreeSerializer, request, partial=True)
        return Response(AdresseSerializer(services.modifier_adresse(adresse, **donnees)).data)

    @extend_schema(responses={204: None}, tags=['Adresses'])
    def delete(self, request, pk):
        services.retirer_adresse(selectors.adresse_de(request.user, pk))
        return Response(status=status.HTTP_204_NO_CONTENT)
