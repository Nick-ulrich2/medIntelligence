"""Serializers du back-office des commandes (coordination)."""

from rest_framework import serializers

from catalogue.models import Metier
from ordres.api.serializers import CommandeSerializer
from ordres.models import Soignant
from paiements.api.serializers import PaiementSerializer


def _personne(utilisateur):
    if utilisateur is None:
        return None
    return {'id': utilisateur.pk, 'nom': f'{utilisateur.prenom} {utilisateur.nom}'.strip() or str(utilisateur)}


class SoignantSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    prenom = serializers.CharField(max_length=150)
    nom = serializers.CharField(max_length=150)
    metier = serializers.ChoiceField(choices=Metier.choices)
    metier_libelle = serializers.CharField(source='get_metier_display', read_only=True)
    telephone = serializers.CharField(max_length=30)
    actif = serializers.BooleanField(required=False, default=True)


class CompteSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    prenom = serializers.CharField()
    nom = serializers.CharField()
    telephone = serializers.CharField()
    email = serializers.EmailField()
    role = serializers.CharField()


class CommandeGestionSerializer(CommandeSerializer):
    """Une ligne de la liste : avec le compte et le soignant complet."""

    compte = CompteSerializer()
    soignant = serializers.SerializerMethodField()

    def get_soignant(self, commande) -> dict | None:
        return SoignantSerializer(commande.soignant).data if commande.soignant else None


class HistoriqueGestionSerializer(serializers.Serializer):
    ancien_statut = serializers.CharField()
    statut = serializers.CharField(source='nouveau_statut')
    libelle = serializers.CharField(source='get_nouveau_statut_display')
    commentaire = serializers.CharField()
    date = serializers.DateTimeField()
    auteur = serializers.SerializerMethodField(help_text='Vide pour un changement automatique.')

    def get_auteur(self, historique) -> dict | None:
        return _personne(historique.auteur)


class CommandeGestionDetailSerializer(CommandeGestionSerializer):
    beneficiaire = serializers.SerializerMethodField()
    historique = HistoriqueGestionSerializer(many=True)
    paiements = serializers.SerializerMethodField(help_text='Toutes les tentatives, les plus récentes d\'abord.')
    annulee_par = serializers.SerializerMethodField()

    def get_beneficiaire(self, commande) -> dict:
        beneficiaire = commande.beneficiaire
        return {
            'id': beneficiaire.pk,
            'prenom': beneficiaire.prenom,
            'nom': beneficiaire.nom,
            'date_naissance': beneficiaire.date_naissance,
            'telephone': beneficiaire.telephone,
        }

    def get_paiements(self, commande) -> list:
        paiements = sorted(commande.paiements.all(), key=lambda p: (p.date_creation, p.pk), reverse=True)
        return PaiementSerializer(paiements, many=True).data

    def get_annulee_par(self, commande) -> dict | None:
        return _personne(commande.annulee_par)


class PageCommandesGestionSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = CommandeGestionSerializer(many=True)


class AffectationSerializer(serializers.Serializer):
    soignant = serializers.PrimaryKeyRelatedField(queryset=Soignant.objects.all())


class UrgenceSerializer(serializers.Serializer):
    urgente = serializers.BooleanField()


class TableauDeBordSerializer(serializers.Serializer):
    commandes_du_jour = serializers.IntegerField()
    urgentes = serializers.IntegerField()
    en_attente_de_paiement = serializers.IntegerField()
    sans_soignant = serializers.IntegerField(help_text='Commandes confirmées qui attendent un soignant.')
    paiements_a_encaisser = serializers.DictField()
    devis_nouveaux = serializers.IntegerField()
    mois = serializers.DictField()


