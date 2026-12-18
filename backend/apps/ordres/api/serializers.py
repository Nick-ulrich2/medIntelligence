from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from catalogue import selectors as catalogue_selectors
from catalogue.tarification import CRENEAUX
from comptes.models import Beneficiaire
from geo.api.serializers import AdresseSerializer
from geo.models import Adresse
from ordres.services import STATUTS_MODIFIABLES_CLIENT
from paiements import selectors as paiements_selectors
from paiements.api.serializers import PaiementResumeSerializer

LIBELLES_CRENEAUX = dict(CRENEAUX)


# --- Entrées --------------------------------------------------------------------------------


@extend_schema_field(OpenApiTypes.INT)
class _ChampDuCompte(serializers.PrimaryKeyRelatedField):
    """Identifiant limité à ce que le compte connecté peut utiliser."""

    def get_queryset(self):
        return self.filtrer(self.context['request'].user)


class BeneficiaireDuCompte(_ChampDuCompte):
    default_error_messages = {'does_not_exist': 'Choisissez une personne de votre liste.'}

    def filtrer(self, compte):
        return Beneficiaire.objects.filter(liens_aidant__aidant=compte).distinct()


class AdresseDuCompte(_ChampDuCompte):
    default_error_messages = {'does_not_exist': 'Choisissez une adresse de votre carnet.'}

    def filtrer(self, compte):
        return (
            Adresse.objects.filter(archivee=False, beneficiaire__liens_aidant__aidant=compte)
            .select_related('quartier')
            .distinct()
        )


@extend_schema_field(OpenApiTypes.INT)
class SoinVisible(serializers.PrimaryKeyRelatedField):
    default_error_messages = {'does_not_exist': "Ce soin n'est pas proposé."}

    def get_queryset(self):
        return catalogue_selectors.soins_visibles()


class CommandeEntreeSerializer(serializers.Serializer):
    beneficiaire = BeneficiaireDuCompte()
    adresse = AdresseDuCompte()
    soin = SoinVisible()
    date_soin = serializers.DateField()
    heure_debut = serializers.TimeField(help_text='Début du créneau, ex. « 08:30 ».')
    besoin = serializers.CharField(max_length=500, required=False, allow_blank=True)
    urgente = serializers.BooleanField(required=False, default=False)


class AnnulationSerializer(serializers.Serializer):
    motif = serializers.CharField(max_length=255)


class ReprogrammationSerializer(serializers.Serializer):
    date_soin = serializers.DateField()
    heure_debut = serializers.TimeField(help_text='Début du créneau, ex. « 08:30 ».')


# --- Sorties --------------------------------------------------------------------------------


class StatutSerializer(serializers.Serializer):
    code = serializers.CharField(source='statut')
    libelle = serializers.CharField(source='get_statut_display')


class LigneSerializer(serializers.Serializer):
    soin = serializers.IntegerField(source='soin_id')
    nom_soin = serializers.CharField()
    nombre_visites = serializers.IntegerField()
    prix_soin = serializers.IntegerField()
    taux_majoration = serializers.IntegerField(help_text='En pourcentage.')
    montant_majoration = serializers.IntegerField()
    montant = serializers.IntegerField(help_text='Prix du soin + majoration.')


class HistoriqueSerializer(serializers.Serializer):
    statut = serializers.CharField(source='nouveau_statut')
    libelle = serializers.CharField(source='get_nouveau_statut_display')
    commentaire = serializers.CharField()
    date = serializers.DateTimeField()


class CommandeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()
    statut = StatutSerializer(source='*')
    beneficiaire = serializers.SerializerMethodField()
    adresse = AdresseSerializer()
    lignes = LigneSerializer(many=True)
    date_soin = serializers.DateField()
    heure_debut = serializers.TimeField(format='%H:%M')
    creneau = serializers.SerializerMethodField()
    besoin = serializers.CharField()
    urgente = serializers.BooleanField()
    frais_deplacement = serializers.IntegerField()
    total = serializers.IntegerField()
    soignant = serializers.SerializerMethodField(help_text='Prénom et métier seulement.')
    paiement = serializers.SerializerMethodField(
        help_text='Tentative valable, sinon la plus récente ; vide si aucun paiement n\'a été lancé.'
    )
    peut_modifier = serializers.SerializerMethodField(
        help_text='Vrai si le client peut encore annuler ou reprogrammer (plus de 30 min avant le créneau).'
    )
    motif_annulation = serializers.CharField()
    date_annulation = serializers.DateTimeField(allow_null=True)
    date_creation = serializers.DateTimeField()

    def get_beneficiaire(self, commande) -> dict:
        return {'id': commande.beneficiaire_id, 'prenom': commande.beneficiaire.prenom, 'nom': commande.beneficiaire.nom}

    def get_creneau(self, commande) -> str:
        return str(LIBELLES_CRENEAUX.get(commande.heure_debut, ''))

    def get_soignant(self, commande) -> dict | None:
        soignant = commande.soignant
        if soignant is None:
            return None
        return {'prenom': soignant.prenom, 'metier': soignant.get_metier_display()}

    @extend_schema_field(PaiementResumeSerializer(allow_null=True))
    def get_paiement(self, commande):
        paiement = paiements_selectors.paiement_actuel(commande.paiements.all())
        return PaiementResumeSerializer(paiement).data if paiement else None

    def get_peut_modifier(self, commande) -> bool:
        return commande.statut in STATUTS_MODIFIABLES_CLIENT and commande.client_peut_modifier()


class CommandeDetailSerializer(CommandeSerializer):
    historique = HistoriqueSerializer(many=True)


class PageCommandesSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = CommandeSerializer(many=True)
