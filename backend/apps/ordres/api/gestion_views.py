"""Back-office des commandes et des soignants (coordination, US-131, US-133)."""

from datetime import datetime

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from core.api.vues import VueGestion, booleen, donnees_valides
from ordres import selectors, services
from ordres.api.gestion_serializers import (
    AffectationSerializer,
    CommandeGestionDetailSerializer,
    CommandeGestionSerializer,
    PageCommandesGestionSerializer,
    SoignantSerializer,
    TableauDeBordSerializer,
    UrgenceSerializer,
)
from ordres.api.serializers import AnnulationSerializer, ReprogrammationSerializer
from ordres.models import FUSEAU_DOUALA, Commande, Soignant

TAG = 'Back-office : commandes'


class Page(PageNumberPagination):
    page_size = 20


def _date(request, nom):
    valeur = request.query_params.get(nom)
    if not valeur:
        return None
    try:
        return datetime.strptime(valeur, '%Y-%m-%d').date()
    except ValueError:
        raise ValidationError({nom: ['Date attendue au format AAAA-MM-JJ.']}, code='invalid')


def _detail(commande_id):
    return Response(CommandeGestionDetailSerializer(selectors.commande_gestion(commande_id)).data)


class CommandesGestionVue(VueGestion):
    @extend_schema(
        parameters=[
            OpenApiParameter('statut', OpenApiTypes.STR, description='Un ou plusieurs statuts, séparés par des virgules.'),
            OpenApiParameter('date', OpenApiTypes.DATE),
            OpenApiParameter('date_min', OpenApiTypes.DATE),
            OpenApiParameter('date_max', OpenApiTypes.DATE),
            OpenApiParameter('urgente', OpenApiTypes.BOOL),
            OpenApiParameter('sans_soignant', OpenApiTypes.BOOL),
            OpenApiParameter('recherche', OpenApiTypes.STR, description='Référence, nom, téléphone ou e-mail.'),
            OpenApiParameter('page', OpenApiTypes.INT),
        ],
        responses=PageCommandesGestionSerializer,
        tags=[TAG],
        operation_id='gestion_commandes_list',
    )
    def get(self, request):
        parametres = request.query_params
        statuts = [s for s in parametres.get('statut', '').split(',') if s]
        inconnus = set(statuts) - set(Commande.Statut.values)
        if inconnus:
            raise ValidationError({'statut': [f'Statut inconnu : {", ".join(sorted(inconnus))}.']}, code='invalid_choice')
        commandes = selectors.commandes_gestion(
            statuts=statuts,
            date=_date(request, 'date'),
            date_min=_date(request, 'date_min'),
            date_max=_date(request, 'date_max'),
            urgente=booleen(parametres.get('urgente')),
            sans_soignant=bool(booleen(parametres.get('sans_soignant'))),
            recherche=parametres.get('recherche', ''),
        )
        pagination = Page()
        page = pagination.paginate_queryset(commandes, request, view=self)
        return pagination.get_paginated_response(CommandeGestionSerializer(page, many=True).data)


class CommandeGestionVue(VueGestion):
    @extend_schema(responses=CommandeGestionDetailSerializer, tags=[TAG])
    def get(self, request, pk):
        return _detail(pk)


class _ActionCommande(VueGestion):
    """POST sur une commande : applique l'action puis renvoie le détail à jour."""

    entree = None

    def agir(self, commande, donnees, auteur):
        raise NotImplementedError

    def executer(self, request, pk):
        commande = selectors.commande_gestion(pk)
        donnees = donnees_valides(self.entree, request) if self.entree else {}
        self.agir(commande, donnees, request.user)
        return _detail(pk)


def _action(nom, entree=None, description=''):
    def decorer(classe):
        def post(self, request, pk):
            return self.executer(request, pk)

        classe.entree = entree
        # Une fonction neuve par classe : extend_schema annote la fonction elle-même.
        classe.post = extend_schema(
            request=entree, responses=CommandeGestionDetailSerializer, tags=[TAG], description=description,
            operation_id=f'gestion_commande_{nom}',
        )(post)
        return classe

    return decorer


@_action('affecter', AffectationSerializer, 'Affecte ou change le soignant d\'une commande confirmée.')
class AffectationVue(_ActionCommande):
    def agir(self, commande, donnees, auteur):
        services.affecter_soignant(commande, donnees['soignant'], auteur)


@_action('demarrer', description='Le soignant est sur place.')
class DemarrageVue(_ActionCommande):
    def agir(self, commande, donnees, auteur):
        services.demarrer_soin(commande, auteur)


@_action('terminer')
class FinVue(_ActionCommande):
    def agir(self, commande, donnees, auteur):
        services.terminer_soin(commande, auteur)


@_action('annuler', AnnulationSerializer)
class AnnulationGestionVue(_ActionCommande):
    def agir(self, commande, donnees, auteur):
        services.annuler_par_coordination(commande, motif=donnees['motif'], auteur=auteur)


@_action(
    'reprogrammer',
    ReprogrammationSerializer,
    'Même tarif obligatoire ; sans la limite des 30 minutes avant le créneau. Le soignant est retiré.',
)
class ReprogrammationGestionVue(_ActionCommande):
    def agir(self, commande, donnees, auteur):
        services.reprogrammer_commande(commande, auteur=auteur, **donnees)


@_action('urgence', UrgenceSerializer)
class UrgenceVue(_ActionCommande):
    def agir(self, commande, donnees, auteur):
        services.definir_urgence(commande, urgente=donnees['urgente'], auteur=auteur)


class SoignantsVue(VueGestion):
    @extend_schema(
        parameters=[
            OpenApiParameter('actif', OpenApiTypes.BOOL),
            OpenApiParameter(
                'pour_commande', OpenApiTypes.INT, description='Seulement les soignants compétents et libres pour cette commande.'
            ),
        ],
        responses=SoignantSerializer(many=True),
        tags=['Back-office : soignants'],
        operation_id='gestion_soignants_list',
    )
    def get(self, request):
        pour_commande = request.query_params.get('pour_commande')
        if pour_commande:
            if not pour_commande.isdigit():
                raise ValidationError({'pour_commande': ['Identifiant de commande attendu.']}, code='invalid')
            soignants = selectors.soignants_pour(selectors.commande_gestion(int(pour_commande)))
        else:
            soignants = selectors.soignants(actif=booleen(request.query_params.get('actif')))
        return Response(SoignantSerializer(soignants, many=True).data)

    @extend_schema(request=SoignantSerializer, responses={201: SoignantSerializer}, tags=['Back-office : soignants'])
    def post(self, request):
        soignant = services.creer_soignant(**donnees_valides(SoignantSerializer, request))
        return Response(SoignantSerializer(soignant).data, status=status.HTTP_201_CREATED)


class SoignantVue(VueGestion):
    @extend_schema(responses=SoignantSerializer, tags=['Back-office : soignants'])
    def get(self, request, pk):
        return Response(SoignantSerializer(Soignant.objects.get(pk=pk)).data)

    @extend_schema(
        request=SoignantSerializer,
        responses=SoignantSerializer,
        tags=['Back-office : soignants'],
        description='Pour désactiver : actif = false. Refusé s\'il a encore des visites à venir.',
    )
    def patch(self, request, pk):
        soignant = Soignant.objects.get(pk=pk)
        donnees = donnees_valides(SoignantSerializer, request, partial=True)
        return Response(SoignantSerializer(services.modifier_soignant(soignant, **donnees)).data)


class TableauDeBordVue(VueGestion):
    @extend_schema(
        parameters=[OpenApiParameter('mois', OpenApiTypes.STR, description='AAAA-MM ; par défaut le mois en cours.')],
        responses=TableauDeBordSerializer,
        tags=[TAG],
    )
    def get(self, request):
        maintenant = timezone.localtime(timezone.now(), FUSEAU_DOUALA)
        mois = request.query_params.get('mois')
        try:
            debut = datetime.strptime(mois, '%Y-%m') if mois else datetime(maintenant.year, maintenant.month, 1)
        except ValueError:
            raise ValidationError({'mois': ['Mois attendu au format AAAA-MM.']}, code='invalid')
        debut = debut.replace(tzinfo=FUSEAU_DOUALA)
        fin = debut.replace(year=debut.year + 1, month=1) if debut.month == 12 else debut.replace(month=debut.month + 1)
        return Response(selectors.tableau_de_bord(maintenant.date(), debut, fin))
