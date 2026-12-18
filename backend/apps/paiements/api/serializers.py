from rest_framework import serializers

from paiements.models import Paiement


class MoyenSerializer(serializers.Serializer):
    code = serializers.CharField()
    libelle = serializers.CharField()


class PaiementEntreeSerializer(serializers.Serializer):
    moyen = serializers.ChoiceField(choices=Paiement.Moyen.choices)
    numero_payeur = serializers.CharField(
        max_length=30, required=False, allow_blank=True, help_text='Obligatoire pour MTN MoMo et Orange Money.'
    )


class SimulationSerializer(serializers.Serializer):
    resultat = serializers.ChoiceField(choices=['reussi', 'echoue'])


class PaiementResumeSerializer(serializers.Serializer):
    """État d'une tentative, tel que le patient le voit (dans le détail d'une commande aussi)."""

    reference = serializers.UUIDField()
    moyen = serializers.SerializerMethodField()
    statut = serializers.SerializerMethodField()
    montant = serializers.IntegerField()

    def get_moyen(self, paiement) -> dict:
        return {'code': paiement.moyen, 'libelle': paiement.get_moyen_display()}

    def get_statut(self, paiement) -> dict:
        return {'code': paiement.statut, 'libelle': paiement.get_statut_display()}


class PaiementSerializer(PaiementResumeSerializer):
    commande = serializers.SerializerMethodField()
    numero_payeur = serializers.CharField()
    date_paiement = serializers.DateTimeField(allow_null=True)
    mode_encaissement = serializers.CharField()
    date_encaissement = serializers.DateTimeField(allow_null=True)
    montant_rembourse = serializers.IntegerField(allow_null=True)
    date_remboursement = serializers.DateTimeField(allow_null=True)
    date_creation = serializers.DateTimeField()

    def get_commande(self, paiement) -> dict:
        return {'id': paiement.commande_id, 'reference': paiement.commande.reference}


class PagePaiementsSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = PaiementSerializer(many=True)
