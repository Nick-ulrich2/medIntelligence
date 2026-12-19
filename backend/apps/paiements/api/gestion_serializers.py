"""Serializers du back-office des paiements (coordination)."""

from rest_framework import serializers

from paiements.api.serializers import PaiementSerializer
from paiements.models import Paiement


def _personne(utilisateur):
    if utilisateur is None:
        return None
    return {'id': utilisateur.pk, 'nom': f'{utilisateur.prenom} {utilisateur.nom}'.strip() or str(utilisateur)}


class PaiementGestionSerializer(PaiementSerializer):
    fournisseur = serializers.CharField()
    reference_fournisseur = serializers.CharField()
    commission = serializers.IntegerField(allow_null=True)
    encaisse_par = serializers.SerializerMethodField()
    motif_remboursement = serializers.CharField()
    rembourse_par = serializers.SerializerMethodField()
    compte = serializers.SerializerMethodField()

    def get_encaisse_par(self, paiement) -> dict | None:
        return _personne(paiement.encaisse_par)

    def get_rembourse_par(self, paiement) -> dict | None:
        return _personne(paiement.rembourse_par)

    def get_compte(self, paiement) -> dict:
        compte = paiement.commande.compte
        return {'id': compte.pk, 'nom': f'{compte.prenom} {compte.nom}'.strip(), 'telephone': compte.telephone}


class PagePaiementsGestionSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = PaiementGestionSerializer(many=True)


class EncaissementSerializer(serializers.Serializer):
    mode_encaissement = serializers.ChoiceField(choices=Paiement.ModeEncaissement.choices)


class RemboursementSerializer(serializers.Serializer):
    montant = serializers.IntegerField(min_value=1)
    motif = serializers.CharField(max_length=255)


class EvenementSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    fournisseur = serializers.CharField()
    identifiant = serializers.CharField()
    paiement = serializers.SerializerMethodField()
    signature_valide = serializers.BooleanField()
    traite = serializers.BooleanField()
    erreur = serializers.CharField()
    contenu = serializers.JSONField()
    date_reception = serializers.DateTimeField()
    date_traitement = serializers.DateTimeField(allow_null=True)

    def get_paiement(self, evenement) -> dict | None:
        paiement = evenement.paiement
        if paiement is None:
            return None
        return {'reference': str(paiement.reference), 'commande': paiement.commande.reference}


class PageEvenementsSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = EvenementSerializer(many=True)
