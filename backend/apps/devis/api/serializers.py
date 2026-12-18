from rest_framework import serializers

from devis.models import DemandeDevis
from geo.models import Quartier


class ChoixSerializer(serializers.Serializer):
    code = serializers.CharField()
    libelle = serializers.CharField()


class ListesDevisSerializer(serializers.Serializer):
    types = ChoixSerializer(many=True)
    types_evenement = ChoixSerializer(many=True)
    secteurs = ChoixSerializer(many=True)


class DemandeDevisEntreeSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=DemandeDevis.Type.choices)
    # Contact.
    organisation = serializers.CharField(max_length=150, required=False, allow_blank=True)
    nom_contact = serializers.CharField(max_length=150)
    fonction_contact = serializers.CharField(max_length=100, required=False, allow_blank=True)
    telephone = serializers.CharField(max_length=30)
    email = serializers.EmailField()
    # Lieu : un quartier de la liste, ou « Autre » avec quartier_precise.
    quartier = serializers.PrimaryKeyRelatedField(queryset=Quartier.objects.all(), required=False, allow_null=True)
    quartier_precise = serializers.CharField(max_length=100, required=False, allow_blank=True)
    adresse_lieu = serializers.CharField(max_length=255)
    date_debut = serializers.DateField(
        required=False, allow_null=True, help_text="Événement : obligatoire. Médecine du travail : démarrage souhaité."
    )
    besoin = serializers.CharField(max_length=1000, required=False, allow_blank=True)
    # Couverture d'événement.
    date_fin = serializers.DateField(required=False, allow_null=True)
    heure_debut = serializers.TimeField(required=False, allow_null=True)
    heure_fin = serializers.TimeField(required=False, allow_null=True)
    type_evenement = serializers.ChoiceField(choices=DemandeDevis.TypeEvenement.choices, required=False, allow_blank=True)
    type_evenement_precise = serializers.CharField(max_length=100, required=False, allow_blank=True)
    nombre_participants = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    # Médecine du travail.
    nombre_employes = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    secteur = serializers.ChoiceField(choices=DemandeDevis.Secteur.choices, required=False, allow_blank=True)
    secteur_precise = serializers.CharField(max_length=100, required=False, allow_blank=True)
    # Champ piège, caché par le site : seul un robot le remplit.
    site_web = serializers.CharField(required=False, allow_blank=True, write_only=True, help_text='Laisser vide.')


class DemandeDevisReponseSerializer(serializers.Serializer):
    reference = serializers.CharField(allow_null=True)
    message = serializers.CharField()
