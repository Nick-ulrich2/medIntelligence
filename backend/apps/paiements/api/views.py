"""API des paiements, côté patient (US-120), et réception des notifications de l'agrégateur."""

from django.conf import settings
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.vues import VueSansConnexion, donnees_valides
from ordres import selectors as ordres_selectors
from paiements import selectors, services
from paiements.api.serializers import (
    MoyenSerializer,
    PagePaiementsSerializer,
    PaiementEntreeSerializer,
    PaiementSerializer,
    SimulationSerializer,
)
from paiements.fournisseurs import FOURNISSEURS, fournisseur
from paiements.fournisseurs.simulateur import Simulateur
from paiements.models import Paiement


class PageDePaiements(PageNumberPagination):
    page_size = 20


class MoyensVue(VueSansConnexion):
    """Moyens de paiement proposés en ce moment (le Mobile Money dépend de l'interrupteur)."""

    @extend_schema(responses=MoyenSerializer(many=True), tags=['Paiements'])
    def get(self, request):
        moyens = [{'code': m.value, 'libelle': m.label} for m in services.moyens_disponibles()]
        return Response(MoyenSerializer(moyens, many=True).data)


class PayerCommandeVue(APIView):
    @extend_schema(
        request=PaiementEntreeSerializer,
        responses={201: PaiementSerializer},
        tags=['Paiements'],
        description=(
            'À la visite : la commande est confirmée tout de suite. Mobile Money : la tentative reste '
            '« en attente » pendant que le payeur valide sur son téléphone ; le site interroge ensuite '
            'GET /api/v1/paiements/<référence>/ toutes les quelques secondes.'
        ),
    )
    def post(self, request, commande_id):
        commande = ordres_selectors.commande_du_compte(request.user, commande_id)
        paiement = services.payer_commande(commande, **donnees_valides(PaiementEntreeSerializer, request))
        return Response(PaiementSerializer(paiement).data, status=status.HTTP_201_CREATED)


class PaiementsVue(APIView):
    @extend_schema(responses=PagePaiementsSerializer, tags=['Paiements'], operation_id='paiements_list')
    def get(self, request):
        pagination = PageDePaiements()
        page = pagination.paginate_queryset(selectors.paiements_du_compte(request.user), request, view=self)
        return pagination.get_paginated_response(PaiementSerializer(page, many=True).data)


class PaiementVue(APIView):
    @extend_schema(responses=PaiementSerializer, tags=['Paiements'])
    def get(self, request, reference):
        paiement = selectors.paiement_du_compte(request.user, reference)
        if paiement.statut == Paiement.Statut.EN_ATTENTE:
            paiement = services.verifier_tentative(paiement)
        return Response(PaiementSerializer(paiement).data)


class NotificationVue(VueSansConnexion):
    """Notification (webhook) de l'agrégateur. Toujours « 200 » une fois le message enregistré,
    pour qu'il ne le renvoie pas en boucle ; les erreurs sont gardées dans EvenementPaiement."""

    @extend_schema(request=None, responses={200: None}, tags=['Paiements'])
    def post(self, request, nom_fournisseur):
        if nom_fournisseur not in FOURNISSEURS:
            raise NotFound()
        connecteur = fournisseur(nom_fournisseur)
        services.traiter_notification(connecteur.nom, connecteur.lire_notification(request))
        return Response(status=status.HTTP_200_OK)


class SimulationVue(VueSansConnexion):
    """Développement seulement (DEBUG) : simule la réponse du payeur à une tentative Mobile Money."""

    @extend_schema(
        request=SimulationSerializer,
        responses={200: OpenApiResponse(description='Réponse appliquée.'), 404: None},
        tags=['Paiements'],
    )
    def post(self, request, reference):
        if not settings.DEBUG:
            raise NotFound()
        resultat = donnees_valides(SimulationSerializer, request)['resultat']
        notification = Simulateur().notification({'reference': str(reference), 'resultat': resultat})
        services.traiter_notification(Simulateur.nom, notification)
        return Response(status=status.HTTP_200_OK)
